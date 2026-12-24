/**
 * First-boot seeding, run from instrumentation.ts when the server starts
 * (SnapDeploy's image does not ship scripts/, so seeding must live in app code).
 * Idempotent: existing data is kept; future slots are topped up for 7 days.
 * scripts/init-db.mjs does the same for local runs.
 */
import { hash } from "bcryptjs";
import { client, db } from "./db";

// Damascus is UTC+3 year-round; build a UTC instant for a local wall time.
function damascus(dayOffset: number, hh: number, mm: number) {
  const nowLocal = new Date(Date.now() + 3 * 3600e3);
  return new Date(Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() + dayOffset, hh - 3, mm));
}
const weekdayOf = (dayOffset: number) => new Date(Date.now() + 3 * 3600e3 + dayOffset * 86400e3).getUTCDay();

const seedGlobal = globalThis as unknown as { __clinicSeedPromise?: Promise<void>; __clinicSeeding?: boolean };
export function seedIfEmpty(): Promise<void> {
  // Singleton: instrumentation and the lazy first-query trigger may race.
  if (!seedGlobal.__clinicSeedPromise) {
    seedGlobal.__clinicSeeding = true; // db wrapper checks this to avoid re-entry deadlock
    seedGlobal.__clinicSeedPromise = doSeed()
      .catch((e) => { seedGlobal.__clinicSeedPromise = undefined; throw e; })
      .finally(() => { seedGlobal.__clinicSeeding = false; });
  }
  return seedGlobal.__clinicSeedPromise;
}
async function doSeed() {
  await db.clinicSettings.upsert({
    where: { id: 1 }, update: {},
    create: {
      id: 1, clinicName: process.env.NEXT_PUBLIC_CLINIC_NAME || "عيادة الشفاء",
      tagline: process.env.NEXT_PUBLIC_CLINIC_TAGLINE || "رعاية متكاملة لابتسامتك",
      phone: "+963 21 000 0000", address: "حلب، سوريا", timezone: "Asia/Damascus", currency: "USD",
    },
  });
  for (let weekday = 0; weekday < 7; weekday++) {
    await db.workingHour.upsert({
      where: { weekday }, update: {},
      create: { weekday, isOpen: weekday >= 1 && weekday <= 5, startTime: "09:00", endTime: "17:00" },
    });
  }

  const email = (process.env.ADMIN_EMAIL || "owner@baymax.local").trim().toLowerCase();
  if (!(await db.user.findUnique({ where: { email } }))) {
    await db.user.create({
      data: {
        name: process.env.ADMIN_NAME || "مالك العيادة", email,
        passwordHash: await hash(process.env.ADMIN_PASSWORD || "BaymaxDemo2026!", 12),
        role: "owner", active: true,
      },
    });
    console.log(`[seed] owner created: ${email}`);
  }

  if ((await db.doctor.count()) === 0) {
    const serviceData: [string, number, number][] = [
      ["فحص وتشخيص", 30, 10], ["تنظيف وتلميع الأسنان", 45, 25], ["حشوة تجميلية", 45, 40],
      ["علاج عصب (لبّي)", 60, 80], ["زراعة أسنان", 90, 450], ["تقويم الأسنان", 60, 300],
    ];
    const serviceIds: number[] = [];
    for (const [name, durationMin, price] of serviceData)
      serviceIds.push((await db.service.create({ data: { name, durationMin, price } })).id);
    const doctorData: [string, string, string, number[]][] = [
      ["سارة الحلبي", "طب أسنان عام", "+963 944 000 001", [0, 1, 2]],
      ["عمر النجار", "علاج عصب وزراعة", "+963 944 000 002", [0, 3, 4]],
      ["ليلى حداد", "تقويم أسنان", "+963 944 000 003", [0, 5]],
    ];
    const doctorIds: number[] = [];
    for (const [name, specialty, phone, svc] of doctorData) {
      const doc = await db.doctor.create({ data: { name, specialty, phone, services: { connect: svc.map((i) => ({ id: serviceIds[i] })) } } });
      doctorIds.push(doc.id);
    }
    const patientData: [string, string, string | null][] = [
      ["أحمد الخطيب", "+963944111222", "حساسية من البنسلين"], ["مريم سالم", "+963944333444", null],
      ["يوسف عثمان", "+963944555666", "متابعة تقويم"], ["نور الدين حسن", "+963944777888", null],
    ];
    const patientIds: number[] = [];
    for (const [name, phone, notes] of patientData)
      patientIds.push((await db.patient.create({ data: { name, phone, notes } })).id);
    await db.dentalFinding.create({
      data: { patientId: patientIds[0], toothNumber: 16, condition: "تسوس", surface: "O", status: "observed", notes: "يحتاج حشوة", recordedBy: "سارة الحلبي" },
    });
    const plan = await db.treatmentPlan.create({ data: { patientId: patientIds[0], title: "الخطة العلاجية", createdBy: "سارة الحلبي" } });
    await db.treatmentPlanItem.create({
      data: { planId: plan.id, toothNumber: 16, surfaces: "O", procedureName: "حشوة تجميلية", price: 40, doctorId: doctorIds[0], sessionsPlanned: 1 },
    });
    console.log("[seed] demo doctors/services/patients seeded");
  }

  // Top up bookable slots for the next 7 days (open weekdays, 10:00-16:30 Damascus).
  const doctors = await db.doctor.findMany({ select: { id: true } });
  const stmts: { sql: string; args: (string | number)[] }[] = [];
  for (let day = 0; day < 7; day++) {
    const wd = weekdayOf(day);
    if (wd < 1 || wd > 5) continue;
    for (const doc of doctors)
      for (let mins = 10 * 60; mins <= 16 * 60 + 30; mins += 30) {
        const dt = damascus(day, Math.floor(mins / 60), mins % 60);
        if (dt.getTime() <= Date.now()) continue;
        stmts.push({ sql: `INSERT OR IGNORE INTO "Slot" ("doctorId","dateTime","booked") VALUES (?,?,0)`, args: [doc.id, dt.toISOString()] });
      }
  }
  if (stmts.length) await client.batch(stmts, "write");

  if ((await db.appointment.count()) === 0) {
    const free = await db.slot.findMany({ where: { booked: false, dateTime: { gt: new Date() } }, orderBy: { dateTime: "asc" }, take: 12 });
    const patients = await db.patient.findMany({ orderBy: { id: "asc" }, take: 4, select: { id: true } });
    const service = await db.service.findFirst({ orderBy: { id: "asc" } });
    const picks = [free[0], free[4], free[8]].filter(Boolean);
    for (let i = 0; i < picks.length && patients[i] && service; i++) {
      const s = picks[i];
      await db.appointment.create({
        data: { patientId: patients[i].id, doctorId: s.doctorId, serviceId: service.id, slotId: s.id, dateTime: s.dateTime, status: "confirmed", channel: "dashboard" },
      });
      await db.slot.update({ where: { id: s.id }, data: { booked: true } });
    }
    if (picks.length) console.log(`[seed] ${picks.length} demo appointments seeded`);
  }
  console.log("[seed] ready");
}
