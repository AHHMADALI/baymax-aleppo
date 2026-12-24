/**
 * Creates the SQLite schema (if missing) and seeds demo data (if empty).
 * Runs automatically on `npm start`, so an ephemeral container DB reseeds
 * itself on every boot. Safe to run repeatedly: existing data is kept,
 * future slots for the next 7 days are topped up.
 * DDL mirrors src/lib/db.ts (MODELS metadata) — keep the two in sync.
 */
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";
import { mkdirSync } from "node:fs";
import path from "node:path";

const DDL = [
 "CREATE TABLE IF NOT EXISTS \"User\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"name\" TEXT NOT NULL, \"email\" TEXT NOT NULL UNIQUE, \"passwordHash\" TEXT NOT NULL, \"role\" TEXT NOT NULL, \"active\" INTEGER NOT NULL, \"createdAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"Doctor\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"name\" TEXT NOT NULL, \"specialty\" TEXT NOT NULL, \"phone\" TEXT)",
 "CREATE TABLE IF NOT EXISTS \"Service\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"name\" TEXT NOT NULL, \"durationMin\" INTEGER NOT NULL, \"price\" REAL NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"Patient\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"name\" TEXT NOT NULL, \"phone\" TEXT NOT NULL UNIQUE, \"notes\" TEXT, \"createdAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"Slot\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\") ON DELETE RESTRICT, \"dateTime\" TEXT NOT NULL, \"booked\" INTEGER NOT NULL, UNIQUE (\"doctorId\", \"dateTime\"))",
 "CREATE TABLE IF NOT EXISTS \"Appointment\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\") ON DELETE RESTRICT, \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\") ON DELETE RESTRICT, \"serviceId\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\") ON DELETE RESTRICT, \"slotId\" INTEGER UNIQUE REFERENCES \"Slot\"(\"id\") ON DELETE RESTRICT, \"dateTime\" TEXT NOT NULL, \"status\" TEXT NOT NULL, \"channel\" TEXT NOT NULL, \"notes\" TEXT, \"createdAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"ClinicSettings\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"clinicName\" TEXT NOT NULL, \"tagline\" TEXT NOT NULL, \"phone\" TEXT NOT NULL, \"address\" TEXT NOT NULL, \"mapUrl\" TEXT NOT NULL, \"logoUrl\" TEXT NOT NULL, \"timezone\" TEXT NOT NULL, \"currency\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"WorkingHour\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"weekday\" INTEGER NOT NULL UNIQUE, \"isOpen\" INTEGER NOT NULL, \"startTime\" TEXT NOT NULL, \"endTime\" TEXT NOT NULL, \"breakFrom\" TEXT, \"breakTo\" TEXT)",
 "CREATE TABLE IF NOT EXISTS \"Holiday\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"date\" TEXT NOT NULL UNIQUE, \"title\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"AuditLog\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"userId\" INTEGER REFERENCES \"User\"(\"id\") ON DELETE SET NULL, \"action\" TEXT NOT NULL, \"entity\" TEXT NOT NULL, \"entityId\" TEXT, \"details\" TEXT, \"ipAddress\" TEXT, \"createdAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"Notification\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"title\" TEXT NOT NULL, \"body\" TEXT NOT NULL, \"type\" TEXT NOT NULL, \"read\" INTEGER NOT NULL, \"createdAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"BookingSession\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"sessionKey\" TEXT NOT NULL UNIQUE, \"payload\" TEXT NOT NULL, \"expiresAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"DentalFinding\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\") ON DELETE CASCADE, \"toothNumber\" INTEGER NOT NULL, \"condition\" TEXT NOT NULL, \"surface\" TEXT NOT NULL, \"status\" TEXT NOT NULL, \"notes\" TEXT, \"recordedBy\" TEXT, \"createdAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"TreatmentPlan\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\") ON DELETE CASCADE, \"title\" TEXT NOT NULL, \"status\" TEXT NOT NULL, \"notes\" TEXT, \"createdBy\" TEXT, \"createdAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"TreatmentPlanItem\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"planId\" INTEGER NOT NULL REFERENCES \"TreatmentPlan\"(\"id\") ON DELETE CASCADE, \"toothNumber\" INTEGER NOT NULL, \"surfaces\" TEXT NOT NULL, \"procedureName\" TEXT NOT NULL, \"price\" REAL NOT NULL, \"doctorId\" INTEGER REFERENCES \"Doctor\"(\"id\") ON DELETE SET NULL, \"sessionsPlanned\" INTEGER NOT NULL, \"sessionsCompleted\" INTEGER NOT NULL, \"status\" TEXT NOT NULL, \"notes\" TEXT, \"createdAt\" TEXT NOT NULL, \"updatedAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"ClinicalFile\" (\"id\" INTEGER PRIMARY KEY AUTOINCREMENT, \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\") ON DELETE CASCADE, \"category\" TEXT NOT NULL, \"originalName\" TEXT NOT NULL, \"storedName\" TEXT NOT NULL UNIQUE, \"mimeType\" TEXT NOT NULL, \"sizeBytes\" INTEGER NOT NULL, \"uploadedBy\" TEXT, \"createdAt\" TEXT NOT NULL)",
 "CREATE TABLE IF NOT EXISTS \"_DoctorToService\" (\"A\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\") ON DELETE CASCADE, \"B\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\") ON DELETE CASCADE, PRIMARY KEY (\"A\", \"B\"))"
]
;

const url = process.env.DATABASE_URL || "file:./dev.db";
const db = createClient({ url });
const iso = (d) => d.toISOString();
const one = async (sql, args = []) => (await db.execute({ sql, args })).rows[0];
const run = (sql, args = []) => db.execute({ sql, args });

// Damascus is UTC+3 year-round; build a UTC instant for a local wall time.
function damascus(dayOffset, hh, mm) {
  const nowLocal = new Date(Date.now() + 3 * 3600e3);
  return new Date(Date.UTC(nowLocal.getUTCFullYear(), nowLocal.getUTCMonth(), nowLocal.getUTCDate() + dayOffset, hh - 3, mm));
}
const weekdayOf = (dayOffset) => new Date(Date.now() + 3 * 3600e3 + dayOffset * 86400e3).getUTCDay();

async function main() {
  await run("PRAGMA foreign_keys = ON");
  await db.batch(DDL.map((sql) => ({ sql, args: [] })), "write");
  try { mkdirSync(path.resolve(process.env.CLINICAL_FILES_DIR || "./private/clinical-files"), { recursive: true }); } catch {}

  const nowIso = iso(new Date());
  await run(
    `INSERT OR IGNORE INTO "ClinicSettings" ("id","clinicName","tagline","phone","address","mapUrl","logoUrl","timezone","currency","updatedAt") VALUES (1,?,?,?,?,?,?,?,?,?)`,
    [process.env.NEXT_PUBLIC_CLINIC_NAME || "عيادة الشفاء", process.env.NEXT_PUBLIC_CLINIC_TAGLINE || "رعاية متكاملة لابتسامتك", "+963 21 000 0000", "حلب، سوريا", "", "", "Asia/Damascus", "USD", nowIso]
  );
  const hours = [0,1,2,3,4,5,6].map((weekday) => ({ weekday, isOpen: weekday >= 1 && weekday <= 5 ? 1 : 0 }));
  for (const h of hours)
    await run(`INSERT OR IGNORE INTO "WorkingHour" ("weekday","isOpen","startTime","endTime") VALUES (?,?,?,?)`, [h.weekday, h.isOpen, "09:00", "17:00"]);

  // Owner account (only created if missing; change the password after first login).
  const email = (process.env.ADMIN_EMAIL || "owner@baymax.local").trim().toLowerCase();
  if (!(await one(`SELECT "id" FROM "User" WHERE "email" = ?`, [email]))) {
    const password = process.env.ADMIN_PASSWORD || "BaymaxDemo2026!";
    await run(`INSERT INTO "User" ("name","email","passwordHash","role","active","createdAt","updatedAt") VALUES (?,?,?,?,1,?,?)`,
      [process.env.ADMIN_NAME || "مالك العيادة", email, await bcrypt.hash(password, 12), "owner", nowIso, nowIso]);
    console.log(`[init-db] owner created: ${email}`);
  }

  // Demo content, only when the clinic is empty.
  const doctorCount = Number((await one(`SELECT COUNT(*) AS c FROM "Doctor"`)).c);
  if (doctorCount === 0) {
    const services = [
      ["فحص وتشخيص", 30, 10], ["تنظيف وتلميع الأسنان", 45, 25], ["حشوة تجميلية", 45, 40],
      ["علاج عصب (لبّي)", 60, 80], ["زراعة أسنان", 90, 450], ["تقويم الأسنان", 60, 300],
    ];
    const serviceIds = [];
    for (const [name, durationMin, price] of services)
      serviceIds.push(Number((await run(`INSERT INTO "Service" ("name","durationMin","price") VALUES (?,?,?) RETURNING "id"`, [name, durationMin, price])).rows[0].id));
    const doctors = [
      ["سارة الحلبي", "طب أسنان عام", "+963 944 000 001", [0, 1, 2]],
      ["عمر النجار", "علاج عصب وزراعة", "+963 944 000 002", [0, 3, 4]],
      ["ليلى حداد", "تقويم أسنان", "+963 944 000 003", [0, 5]],
    ];
    const doctorIds = [];
    for (const [name, specialty, phone, svc] of doctors) {
      const id = Number((await run(`INSERT INTO "Doctor" ("name","specialty","phone") VALUES (?,?,?) RETURNING "id"`, [name, specialty, phone])).rows[0].id);
      doctorIds.push(id);
      for (const i of svc) await run(`INSERT OR IGNORE INTO "_DoctorToService" ("A","B") VALUES (?,?)`, [id, serviceIds[i]]);
    }
    const patients = [
      ["أحمد الخطيب", "+963944111222", "حساسية من البنسلين"], ["مريم سالم", "+963944333444", null],
      ["يوسف عثمان", "+963944555666", "متابعة تقويم"], ["نور الدين حسن", "+963944777888", null],
    ];
    const patientIds = [];
    for (const [name, phone, notes] of patients)
      patientIds.push(Number((await run(`INSERT INTO "Patient" ("name","phone","notes","createdAt") VALUES (?,?,?,?) RETURNING "id"`, [name, phone, notes, nowIso])).rows[0].id));
    await run(`INSERT INTO "DentalFinding" ("patientId","toothNumber","condition","surface","status","notes","recordedBy","createdAt") VALUES (?,?,?,?,?,?,?,?)`,
      [patientIds[0], 16, "تسوس", "O", "observed", "يحتاج حشوة", "سارة الحلبي", nowIso]);
    const planId = Number((await run(`INSERT INTO "TreatmentPlan" ("patientId","title","status","notes","createdBy","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?) RETURNING "id"`,
      [patientIds[0], "الخطة العلاجية", "active", null, "سارة الحلبي", nowIso, nowIso])).rows[0].id);
    await run(`INSERT INTO "TreatmentPlanItem" ("planId","toothNumber","surfaces","procedureName","price","doctorId","sessionsPlanned","sessionsCompleted","status","notes","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [planId, 16, "O", "حشوة تجميلية", 40, doctorIds[0], 1, 0, "planned", null, nowIso, nowIso]);
    console.log("[init-db] demo doctors/services/patients seeded");
  }

  // Top up bookable slots for the next 7 days (open weekdays, 10:00-16:30 Damascus).
  const doctors = (await db.execute(`SELECT "id" FROM "Doctor"`)).rows;
  const slotStmts = [];
  for (let day = 0; day < 7; day++) {
    const wd = weekdayOf(day);
    if (wd < 1 || wd > 5) continue;
    for (const doc of doctors)
      for (let mins = 10 * 60; mins <= 16 * 60 + 30; mins += 30) {
        const dt = damascus(day, Math.floor(mins / 60), mins % 60);
        if (dt.getTime() <= Date.now()) continue;
        slotStmts.push({ sql: `INSERT OR IGNORE INTO "Slot" ("doctorId","dateTime","booked") VALUES (?,?,0)`, args: [Number(doc.id), iso(dt)] });
      }
  }
  const added = slotStmts.length ? (await db.batch(slotStmts, "write")).reduce((n, r) => n + r.rowsAffected, 0) : 0;

  // A few demo appointments on the first free slots, only if none exist yet.
  const apptCount = Number((await one(`SELECT COUNT(*) AS c FROM "Appointment"`)).c);
  if (apptCount === 0) {
    const free = (await db.execute(`SELECT s."id" AS slotId, s."doctorId" AS doctorId, s."dateTime" AS dateTime FROM "Slot" s WHERE s."booked" = 0 ORDER BY s."dateTime" ASC LIMIT 12`)).rows;
    const patients = (await db.execute(`SELECT "id" FROM "Patient" ORDER BY "id" ASC LIMIT 4`)).rows;
    const service = await one(`SELECT "id" FROM "Service" ORDER BY "id" ASC LIMIT 1`);
    const picks = [free[0], free[4], free[8]].filter(Boolean);
    for (let i = 0; i < picks.length && patients[i] && service; i++) {
      const s = picks[i];
      await run(`INSERT INTO "Appointment" ("patientId","doctorId","serviceId","slotId","dateTime","status","channel","notes","createdAt","updatedAt") VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [Number(patients[i].id), Number(s.doctorId), Number(service.id), Number(s.slotId), String(s.dateTime), "confirmed", "dashboard", null, nowIso, nowIso]);
      await run(`UPDATE "Slot" SET "booked" = 1 WHERE "id" = ?`, [Number(s.slotId)]);
    }
    if (picks.length) console.log(`[init-db] ${picks.length} demo appointments seeded`);
  }
  console.log(`[init-db] ready (${url}); slots topped up: ${added}`);
}
main().then(() => process.exit(0)).catch((e) => { console.error("[init-db] failed:", e); process.exit(1); });
