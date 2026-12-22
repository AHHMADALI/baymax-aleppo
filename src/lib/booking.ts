import { ensureDb } from "./ensure-db";
import { db } from "./db";
import { doctors, services, patients, slots, appointments, doctorServices } from "./schema";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { normalizeSyrianPhone, validateName, parseDate, ValidationError, SYRIAN_PHONE_MSG } from "./validate";
import { damascusToUtc, damascusDayRange, damascusToday, formatDamascusTime, formatDamascusDateTime } from "./time";
import { formatSYP } from "./validate";
import { ensureAutoSlots, notifyOwner } from "./clinic";
import { createHash, randomBytes } from "crypto";

export function newCancelToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

/* ============================================================
   محرك الحجز الموحّد — يستخدمه الشات بوت + تلغرام + واتساب + الداش بورد
   الحجز محادثة خطوة بخطوة (state machine) تُخزن في ذاكرة بسيطة.
   يمكن استبدالها بـ Redis في الإنتاج.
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
const MAX_SESSIONS = 5000;
const sessions = new Map<string, { s: Session; expiresAt: number }>();

export function getSession(key: string): Session {
  const entry = sessions.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    sessions.delete(key);
    return { step: "SERVICE" };
  }
  return entry.s;
}
export function setSession(key: string, s: Session) {
  if (sessions.size >= MAX_SESSIONS && !sessions.has(key)) {
    const now = Date.now();
    for (const [k, v] of sessions) if (v.expiresAt <= now) sessions.delete(k);
    if (sessions.size >= MAX_SESSIONS) {
      const oldest = sessions.keys().next().value;
      if (oldest) sessions.delete(oldest);
    }
  }
  sessions.set(key, { s, expiresAt: Date.now() + SESSION_TTL_MS });
}
export function clearSession(key: string) { sessions.delete(key); }

/* ---------- أدوات مساعدة ---------- */

export async function listServices() {
  return db.select().from(services).orderBy(asc(services.id));
}
export async function listDoctors(serviceId?: number) {
  const rows = serviceId
    ? await db.select({ doctor: doctors }).from(doctors)
        .innerJoin(doctorServices, eq(doctorServices.doctorId, doctors.id))
        .where(eq(doctorServices.serviceId, serviceId))
        .orderBy(asc(doctors.id))
    : await db.select({ doctor: doctors }).from(doctors).orderBy(asc(doctors.id));
  const result = [];
  for (const { doctor } of rows) {
    const svc = await db.select({ service: services }).from(services)
      .innerJoin(doctorServices, eq(doctorServices.serviceId, services.id))
      .where(eq(doctorServices.doctorId, doctor.id));
    result.push({ ...doctor, services: svc.map((r) => r.service) });
  }
  return result;
}
export async function availableSlots(doctorId: number, date: string) {
  parseDate(date, "التاريخ");
  await ensureAutoSlots();
  const range = damascusDayRange(date);
  const start = new Date(Math.max(range.start.getTime(), Date.now()));
  const end = range.end;
  return db.select().from(slots)
    .where(and(eq(slots.doctorId, doctorId), eq(slots.booked, false),
      gte(slots.dateTime, start), lte(slots.dateTime, end)))
    .orderBy(asc(slots.dateTime));
}
export async function findOrCreatePatient(name: string, phone: string) {
  const cleanName = validateName(name, "اسم المريض");
  const normalized = normalizeSyrianPhone(phone);
  const [patient] = await db.insert(patients).values({ name: cleanName, phone: normalized })
    .onConflictDoUpdate({ target: patients.phone, set: { name: cleanName } }).returning();
  return patient;
}
async function getDoctorOrThrow(id: number) {
  const [doctor] = await db.select().from(doctors).where(eq(doctors.id, id));
  if (!doctor) throw new Error("Doctor not found");
  return doctor;
}
async function getServiceOrThrow(id: number) {
  const [service] = await db.select().from(services).where(eq(services.id, id));
  if (!service) throw new Error("Service not found");
  return service;
}

/* ---------- إتمام الحجز ---------- */
export async function confirmAppointment(s: Session, channel: Channel, contactRef?: string) {
  if (!s.serviceId || !s.doctorId || !s.date || !s.time || !s.name || !s.phone)
    throw new ValidationError("بيانات الحجز ناقصة، ابدأ من جديد.");
  const name = validateName(s.name, "اسم المريض");
  const phone = normalizeSyrianPhone(s.phone);
  const { date: day } = parseDate(s.date, "التاريخ");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.time)) throw new ValidationError("الوقت غير صحيح.");
  const dateTime = damascusToUtc(s.date, s.time);
  void day;
  if (dateTime.getTime() <= Date.now()) throw new ValidationError("هذا الموعد مضى، اختر وقتاً قادماً.");
  const [doctor, service] = await Promise.all([
    getDoctorOrThrow(s.doctorId),
    getServiceOrThrow(s.serviceId),
  ]);
  const [offers] = await db.select().from(doctorServices)
    .where(and(eq(doctorServices.doctorId, s.doctorId), eq(doctorServices.serviceId, s.serviceId)));
  if (!offers) throw new ValidationError("هذا الطبيب لا يقدّم هذه الخدمة.");
  const patient = await findOrCreatePatient(name, phone);
  // قفل الوقت ذرياً: تحديث مشروط بأنه ما يزال متاحاً
  const [slotRow] = await db.select().from(slots)
    .where(and(eq(slots.doctorId, s.doctorId), eq(slots.dateTime, dateTime)));
  if (!slotRow) throw new ValidationError("هذا الوقت غير متاح.");
  const claimed = await db.update(slots).set({ booked: true })
    .where(and(eq(slots.id, slotRow.id), eq(slots.booked, false))).returning();
  if (!claimed.length) throw new ValidationError("هذا الوقت حُجز للتو، اختر وقتاً آخر.");
  const slot = claimed[0];
  const { token, hash } = newCancelToken();
  const [appt] = await db.insert(appointments).values({
    patientId: patient.id, doctorId: doctor.id, serviceId: service.id,
    slotId: slot.id, dateTime, channel,
    price: Math.round(service.price), paid: 0, cancelTokenHash: hash,
    contactRef: contactRef ?? null,
  }).returning();
  await notifyOwner("booking",
    `حجز جديد #${appt.id}: ${patient.name} — د. ${doctor.name} — ${service.name} — ${formatDamascusDateTime(dateTime)}`, appt.id);
  return { ...appt, patient, doctor, service, cancelToken: token };
}

/* ---------- محرك المحادثة: يستقبل رسالة المستخدم ويعيد رد البوت ---------- */
export async function handleMessage(channel: Channel, userId: string, text: string): Promise<string> {
  await ensureDb();
  if (typeof text !== "string" || text.length > 500) return "رسالة طويلة جداً، اختصرها لو سمحت.";
  const key = `${channel}:${String(userId).slice(0, 64)}`;
  const s = getSession(key);
  const t = text.trim();

  if (t === "/start" || t === "ابدأ" || t.toLowerCase() === "start") {
    clearSession(key);
    const services = await listServices();
    setSession(key, { step: "SERVICE" });
    return [
      "أهلاً بك في نظام حجز مواعيد العيادة 🏥",
      "اختر الخدمة المطلوبة:",
      ...services.map((sv, i) => `${i + 1}. ${sv.name} (${sv.durationMin} دقيقة - ${formatSYP(sv.price)})`),
      "",
      "أرسل رقم الخدمة.",
    ].join("\n");
  }

  if (t === "إلغاء" || t.toLowerCase() === "cancel") {
    clearSession(key);
    return "تم إلغاء الحجز. أرسل /start للبدء من جديد.";
  }

  switch (s.step) {
    case "SERVICE": {
      const services = await listServices();
      const idx = /^\d{1,3}$/.test(t) ? parseInt(t, 10) - 1 : -1;
      if (isNaN(idx) || !services[idx])
        return "رقم غير صحيح. أرسل رقم الخدمة من القائمة، أو /start للبدء.";
      const doctors = await listDoctors(services[idx].id);
      if (!doctors.length) return "لا يوجد أطباء لهذه الخدمة حالياً.";
      setSession(key, { ...s, step: "DOCTOR", serviceId: services[idx].id });
      return ["اختر الطبيب:", ...doctors.map((d, i) => `${i + 1}. د. ${d.name} — ${d.specialty}`), "", "أرسل رقم الطبيب."].join("\n");
    }
    case "DOCTOR": {
      const doctors = await listDoctors(s.serviceId);
      const idx = /^\d{1,3}$/.test(t) ? parseInt(t, 10) - 1 : -1;
      if (isNaN(idx) || !doctors[idx]) return "رقم غير صحيح، أعد المحاولة.";
      setSession(key, { ...s, step: "DATE", doctorId: doctors[idx].id });
      return "أرسل تاريخ الموعد بصيغة YYYY-MM-DD (مثال: 2026-12-25):";
    }
    case "DATE": {
      let parsed: { date: Date };
      try { parsed = parseDate(t, "التاريخ"); }
      catch { return "صيغة التاريخ غير صحيحة. مثال: 2026-12-25"; }
      if (t < damascusToday()) return "لا يمكن الحجز بتاريخ مضى. أرسل تاريخاً قادماً:";
      const today = new Date(); today.setHours(0, 0, 0, 0);
      if (parsed.date.getTime() > today.getTime() + 90 * 86400000)
        return "الحجز متاح لثلاثة أشهر قادمة فقط. أرسل تاريخاً أقرب:";
      const slots = await availableSlots(s.doctorId!, t);
      if (!slots.length) return "لا توجد أوقات متاحة في هذا التاريخ. أرسل تاريخاً آخر:";
      setSession(key, { ...s, step: "TIME", date: t });
      return ["الأوقات المتاحة:", ...slots.map((sl, i) => `${i + 1}. ${formatDamascusTime(sl.dateTime)}`) , "", "أرسل رقم الوقت."].join("\n");
    }
    case "TIME": {
      const slots = await availableSlots(s.doctorId!, s.date!);
      const idx = /^\d{1,3}$/.test(t) ? parseInt(t, 10) - 1 : -1;
      if (isNaN(idx) || !slots[idx]) return "رقم غير صحيح، أعد المحاولة.";
      setSession(key, { ...s, step: "NAME", time: formatDamascusTime(slots[idx].dateTime) });
      return "ما الاسم الكامل للمريض؟";
    }
    case "NAME": {
      let name: string;
      try { name = validateName(t, "اسم المريض"); }
      catch (e) { return e instanceof ValidationError ? e.message : "الاسم غير صحيح، أعد المحاولة."; }
      setSession(key, { ...s, step: "PHONE", name });
      return "أرسل رقم هاتف المريض السوري بصيغة 09xxxxxxxx أو +9639xxxxxxxx:";
    }
    case "PHONE": {
      let phone: string;
      try { phone = normalizeSyrianPhone(t); }
      catch { return SYRIAN_PHONE_MSG; }
      setSession(key, { ...s, step: "CONFIRM", phone });
      const [sv, doc] = await Promise.all([
        getServiceOrThrow(s.serviceId!),
        getDoctorOrThrow(s.doctorId!),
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
        const appt = await confirmAppointment(s, channel, String(userId).slice(0, 64));
        clearSession(key);
        return [
          "تم الحجز بنجاح ✅",
          `رقم الحجز: #${appt.id}`,
          `د. ${appt.doctor.name} — ${appt.service.name}`,
          `الموعد: ${formatDamascusDateTime(appt.dateTime)}`,
          `السعر: ${formatSYP(appt.price)}`,
          "",
          "نراك في الموعد. أرسل /start لحجز موعد آخر.",
        ].join("\n");
      } catch (e: any) {
        clearSession(key);
        return "عذراً، هذا الوقت حُجز للتو. أرسل /start للمحاولة بوقت آخر.";
      }
    }
    default:
      clearSession(key);
      return "أرسل /start للبدء.";
  }
}
