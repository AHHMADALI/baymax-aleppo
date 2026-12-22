import { ensureDb } from "./ensure-db";
import { db } from "./db";
import { doctors, services, patients, slots, appointments, doctorServices } from "./schema";
import { and, asc, eq, gte, lte } from "drizzle-orm";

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

const sessions = new Map<string, Session>(); // key: `${channel}:${userId}`

export function getSession(key: string): Session {
  return sessions.get(key) ?? { step: "SERVICE" };
}
export function setSession(key: string, s: Session) { sessions.set(key, s); }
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
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(`${date}T23:59:59`);
  return db.select().from(slots)
    .where(and(eq(slots.doctorId, doctorId), eq(slots.booked, false),
      gte(slots.dateTime, start), lte(slots.dateTime, end)))
    .orderBy(asc(slots.dateTime));
}
export async function findOrCreatePatient(name: string, phone: string) {
  const [existing] = await db.select().from(patients).where(eq(patients.phone, phone));
  if (existing) return existing;
  const [created] = await db.insert(patients).values({ name, phone }).returning();
  return created;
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
export async function confirmAppointment(s: Session, channel: Channel) {
  if (!s.serviceId || !s.doctorId || !s.date || !s.time || !s.name || !s.phone)
    throw new Error("Incomplete session");
  const patient = await findOrCreatePatient(s.name, s.phone);
  const dateTime = new Date(`${s.date}T${s.time}:00`);
  const [slot] = await db.select().from(slots)
    .where(and(eq(slots.doctorId, s.doctorId), eq(slots.dateTime, dateTime), eq(slots.booked, false)));
  if (!slot) throw new Error("Slot no longer available");
  await db.update(slots).set({ booked: true }).where(eq(slots.id, slot.id));
  const [doctor, service] = await Promise.all([
    getDoctorOrThrow(s.doctorId),
    getServiceOrThrow(s.serviceId),
  ]);
  const [appt] = await db.insert(appointments).values({
    patientId: patient.id, doctorId: doctor.id, serviceId: service.id,
    slotId: slot.id, dateTime, channel,
  }).returning();
  return { ...appt, patient, doctor, service };
}

/* ---------- محرك المحادثة: يستقبل رسالة المستخدم ويعيد رد البوت ---------- */
export async function handleMessage(channel: Channel, userId: string, text: string): Promise<string> {
  await ensureDb();
  const key = `${channel}:${userId}`;
  const s = getSession(key);
  const t = text.trim();

  if (t === "/start" || t === "ابدأ" || t.toLowerCase() === "start") {
    clearSession(key);
    const services = await listServices();
    setSession(key, { step: "SERVICE" });
    return [
      "أهلاً بك في نظام حجز مواعيد العيادة 🏥",
      "اختر الخدمة المطلوبة:",
      ...services.map((sv, i) => `${i + 1}. ${sv.name} (${sv.durationMin} دقيقة - ${sv.price}$)`),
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
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !services[idx])
        return "رقم غير صحيح. أرسل رقم الخدمة من القائمة، أو /start للبدء.";
      const doctors = await listDoctors(services[idx].id);
      if (!doctors.length) return "لا يوجد أطباء لهذه الخدمة حالياً.";
      setSession(key, { ...s, step: "DOCTOR", serviceId: services[idx].id });
      return ["اختر الطبيب:", ...doctors.map((d, i) => `${i + 1}. د. ${d.name} — ${d.specialty}`), "", "أرسل رقم الطبيب."].join("\n");
    }
    case "DOCTOR": {
      const doctors = await listDoctors(s.serviceId);
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !doctors[idx]) return "رقم غير صحيح، أعد المحاولة.";
      setSession(key, { ...s, step: "DATE", doctorId: doctors[idx].id });
      return "أرسل تاريخ الموعد بصيغة YYYY-MM-DD (مثال: 2026-12-25):";
    }
    case "DATE": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return "صيغة التاريخ غير صحيحة. مثال: 2026-12-25";
      const slots = await availableSlots(s.doctorId!, t);
      if (!slots.length) return "لا توجد أوقات متاحة في هذا التاريخ. أرسل تاريخاً آخر:";
      setSession(key, { ...s, step: "TIME", date: t });
      return ["الأوقات المتاحة:", ...slots.map((sl, i) => `${i + 1}. ${sl.dateTime.toTimeString().slice(0, 5)}`) , "", "أرسل رقم الوقت."].join("\n");
    }
    case "TIME": {
      const slots = await availableSlots(s.doctorId!, s.date!);
      const idx = parseInt(t, 10) - 1;
      if (isNaN(idx) || !slots[idx]) return "رقم غير صحيح، أعد المحاولة.";
      setSession(key, { ...s, step: "NAME", time: slots[idx].dateTime.toTimeString().slice(0, 5) });
      return "ما الاسم الكامل للمريض؟";
    }
    case "NAME": {
      setSession(key, { ...s, step: "PHONE", name: t });
      return "أرسل رقم هاتف المريض (مع رمز الدولة، مثال: +9639XXXXXXXX):";
    }
    case "PHONE": {
      if (!/^\+?\d{7,15}$/.test(t.replace(/\s/g, ""))) return "رقم الهاتف غير صحيح، أعد المحاولة.";
      setSession(key, { ...s, step: "CONFIRM", phone: t });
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
        const appt = await confirmAppointment(s, channel);
        clearSession(key);
        return [
          "تم الحجز بنجاح ✅",
          `رقم الحجز: #${appt.id}`,
          `د. ${appt.doctor.name} — ${appt.service.name}`,
          `الموعد: ${appt.dateTime.toLocaleString("ar")}`,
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
