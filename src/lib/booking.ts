import { db } from "./db";
import { clinicDateTime, clinicDayBounds, formatClinicDateTime, formatClinicTime } from "./time";

/* ============================================================
   محرك الحجز الموحّد — يستخدمه الشات بوت + تلغرام + واتساب + الداش بورد
   جلسات محادثة الحجز تُحفظ في قاعدة البيانات مع مدة صلاحية محددة.
   ============================================================ */

export type Channel = "chatbot" | "telegram" | "whatsapp";

export interface Session {
  step: "SERVICE" | "DOCTOR" | "DATE" | "TIME" | "NAME" | "PHONE" | "CONFIRM" | "DONE";
  serviceId?: number;
  doctorId?: number;
  date?: string;       // YYYY-MM-DD
  time?: string;       // HH:mm
  name?: string;
  phone?: string;
}

const SESSION_TTL_MS = 30 * 60 * 1000;
export async function getSession(key: string): Promise<Session> {
  const saved = await db.bookingSession.findUnique({ where: { sessionKey: key } });
  if (!saved || saved.expiresAt.getTime() <= Date.now()) {
    if (saved) await db.bookingSession.delete({ where: { sessionKey: key } }).catch(() => undefined);
    return { step: "SERVICE" };
  }
  try { return JSON.parse(saved.payload) as Session; } catch { return { step: "SERVICE" }; }
}
export async function setSession(key: string, s: Session) {
  await db.bookingSession.upsert({ where: { sessionKey: key }, update: { payload: JSON.stringify(s), expiresAt: new Date(Date.now() + SESSION_TTL_MS) }, create: { sessionKey: key, payload: JSON.stringify(s), expiresAt: new Date(Date.now() + SESSION_TTL_MS) } });
}
export async function clearSession(key: string) { await db.bookingSession.deleteMany({ where: { sessionKey: key } }); }

/* ---------- أدوات مساعدة ---------- */

export async function listServices() {
  return db.service.findMany({ orderBy: { id: "asc" } });
}
export async function listDoctors(serviceId?: number) {
  return db.doctor.findMany({
    where: serviceId ? { services: { some: { id: serviceId } } } : {},
    include: { services: true },
  });
}
export async function availableSlots(doctorId: number, date: string) {
  const { start, end } = await clinicDayBounds(date);
  return db.slot.findMany({
    where: { doctorId, booked: false, dateTime: { gte: start, lt: end } },
    orderBy: { dateTime: "asc" },
  });
}
export async function findOrCreatePatient(name: string, phone: string) {
  const existing = await db.patient.findUnique({ where: { phone } });
  if (existing) return existing;
  return db.patient.create({ data: { name, phone } });
}

/* ---------- إتمام الحجز ---------- */
export async function confirmAppointment(s: Session, channel: Channel) {
  if (!s.serviceId || !s.doctorId || !s.date || !s.time || !s.name || !s.phone) throw new Error("Incomplete session");
  const dateTime = await clinicDateTime(s.date, s.time);
  if (Number.isNaN(dateTime.getTime()) || dateTime.getTime() < Date.now()) throw new Error("Invalid appointment date");
  return db.$transaction(async (tx) => {
    const patient = await tx.patient.upsert({ where: { phone: s.phone! }, update: { name: s.name! }, create: { name: s.name!, phone: s.phone! } });
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${s.doctorId}:${dateTime.toISOString()}`}))`;
    const existing = await tx.appointment.findFirst({ where: { doctorId: s.doctorId!, dateTime, status: { not: "cancelled" } } });
    if (existing) throw new Error("Doctor already has an appointment at this time");
    const slot = await tx.slot.findFirst({ where: { doctorId: s.doctorId!, dateTime, booked: false } });
    if (!slot) throw new Error("Slot no longer available");
    const locked = await tx.slot.updateMany({ where: { id: slot.id, booked: false }, data: { booked: true } });
    if (locked.count !== 1) throw new Error("Slot already taken");
    const [doctor, service] = await Promise.all([
      tx.doctor.findUniqueOrThrow({ where: { id: s.doctorId! } }),
      tx.service.findUniqueOrThrow({ where: { id: s.serviceId! } }),
    ]);
    return tx.appointment.create({
      data: { patientId: patient.id, doctorId: doctor.id, serviceId: service.id, slotId: slot.id, dateTime, channel },
      include: { patient: true, doctor: true, service: true },
    });
  });
}

/* ---------- محرك المحادثة: يستقبل رسالة المستخدم ويعيد رد البوت ---------- */
export async function handleMessage(channel: Channel, userId: string, text: string): Promise<string> {
  const key = `${channel}:${userId}`;
  const s = await getSession(key);
  const t = text.trim();

  if (t === "/start" || t === "ابدأ" || t.toLowerCase() === "start") {
    await clearSession(key);
    const services = await listServices();
    await setSession(key, { step: "SERVICE" });
    return [
      "أهلاً بك في نظام حجز مواعيد العيادة 🏥",
      "اختر الخدمة المطلوبة:",
      ...services.map((sv, i) => `${i + 1}. ${sv.name} (${sv.durationMin} دقيقة - ${sv.price}$)`),
      "",
      "أرسل رقم الخدمة.",
    ].join("\n");
  }

  if (t === "إلغاء" || t.toLowerCase() === "cancel") {
    await clearSession(key);
    return "تم إلغاء الحجز. أرسل /start للبدء من جديد.";
  }

  switch (s.step) {
    case "SERVICE": {
      const services = await listServices();
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !services[idx])
        return "رقم غير صحيح. أرسل رقم الخدمة من القائمة، أو /start للبدء.";
      const doctors = await listDoctors(services[idx].id);
      if (!doctors.length) return "لا يوجد أطباء لهذه الخدمة حالياً.";
      await setSession(key, { ...s, step: "DOCTOR", serviceId: services[idx].id });
      return ["اختر الطبيب:", ...doctors.map((d, i) => `${i + 1}. د. ${d.name} — ${d.specialty}`), "", "أرسل رقم الطبيب."].join("\n");
    }
    case "DOCTOR": {
      const doctors = await listDoctors(s.serviceId);
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !doctors[idx]) return "رقم غير صحيح، أعد المحاولة.";
      await setSession(key, { ...s, step: "DATE", doctorId: doctors[idx].id });
      return "أرسل تاريخ الموعد بصيغة YYYY-MM-DD (مثال: 2026-12-25):";
    }
    case "DATE": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return "صيغة التاريخ غير صحيحة. مثال: 2026-12-25";
      const slots = await availableSlots(s.doctorId!, t);
      if (!slots.length) return "لا توجد أوقات متاحة في هذا التاريخ. أرسل تاريخاً آخر:";
      await setSession(key, { ...s, step: "TIME", date: t });
      const slotTimes = await Promise.all(slots.map(async (sl, i) => `${i + 1}. ${await formatClinicTime(sl.dateTime)}`));
      return ["الأوقات المتاحة:", ...slotTimes, "", "أرسل رقم الوقت."].join("\n");
    }
    case "TIME": {
      const slots = await availableSlots(s.doctorId!, s.date!);
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !slots[idx]) return "رقم غير صحيح، أعد المحاولة.";
      await setSession(key, { ...s, step: "NAME", time: await formatClinicTime(slots[idx].dateTime) });
      return "ما الاسم الكامل للمريض؟";
    }
    case "NAME": {
      await setSession(key, { ...s, step: "PHONE", name: t });
      return "أرسل رقم هاتف المريض (مع رمز الدولة، مثال: +9639XXXXXXXX):";
    }
    case "PHONE": {
      if (!/^\+?\d{7,15}$/.test(t.replace(/\s/g, ""))) return "رقم الهاتف غير صحيح، أعد المحاولة.";
      await setSession(key, { ...s, step: "CONFIRM", phone: t });
      const [sv, doc] = await Promise.all([
        db.service.findUniqueOrThrow({ where: { id: s.serviceId! } }),
        db.doctor.findUniqueOrThrow({ where: { id: s.doctorId! } }),
      ]);
      return [
        "تأكيد الحجز ✅",
        `المريض: ${s.name}`,
        `الخدمة: ${sv.name}`,
        `الطبيب: د. ${doc.name}`,
        `الموعد: ${s.date} الساعة ${s.time}`,
        "",
        "أرسل «تأكيد» للحجز أو «إلغاء» للخروج.",
      ].join("\n");
    }
    case "CONFIRM": {
      if (t !== "تأكيد") return "أرسل «تأكيد» أو «إلغاء».";
      try {
        const appt = await confirmAppointment(s, channel);
        await clearSession(key);
        return [
          "تم الحجز بنجاح ✅",
          `رقم الحجز: #${appt.id}`,
          `د. ${appt.doctor.name} — ${appt.service.name}`,
          `الموعد: ${await formatClinicDateTime(appt.dateTime)}`,
          "",
          "نراك في الموعد. أرسل /start لحجز موعد آخر.",
        ].join("\n");
      } catch (e: any) {
        await clearSession(key);
        return "عذراً، هذا الوقت حُجز للتو. أرسل /start للمحاولة بوقت آخر.";
      }
    }
    default:
      await clearSession(key);
      return "أرسل /start للبدء.";
  }
}
