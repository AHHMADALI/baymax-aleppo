"use server";
import { db } from "@/lib/db";
import { doctors, services, patients, slots, appointments, doctorServices, clinicSettings, waitlist, notifications } from "@/lib/schema";
import { and, eq, gt, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { damascusToUtc, damascusToday } from "@/lib/time";
import { markNoShows } from "@/lib/no-show";
import { ensureAutoSlots, notifyOwner } from "@/lib/clinic";
import { newCancelToken } from "@/lib/booking";
import {
  ValidationError, validateName, validateNotes, normalizeSyrianPhone, optionalSyrianPhone,
  parseId, parseIntInRange, parsePrice, parseMoney, parseDate, parseTime, parseFutureDateTime, cleanText,
} from "@/lib/validate";

/* كل إجراء: تحقق كامل، وأي خطأ يرجع رسالة عربية بالصفحة بدل انهيار السيرفر */
async function run(page: string, okMsg: string, fn: () => Promise<void>): Promise<never> {
  try {
    await fn();
  } catch (e) {
    if (e instanceof ValidationError)
      redirect(`${page}?error=${encodeURIComponent(e.message)}`);
    console.error("dashboard action error", e);
    redirect(`${page}?error=${encodeURIComponent("حدث خطأ غير متوقع، حاول مجدداً.")}`);
  }
  redirect(`${page}?ok=${encodeURIComponent(okMsg)}`);
}

async function mustExist<T>(rows: Promise<T[]>, msg: string): Promise<T> {
  const [row] = await rows;
  if (!row) throw new ValidationError(msg);
  return row;
}

export async function addPatient(formData: FormData) {
  return run("/dashboard/patients", "تم حفظ المريض ✅", async () => {
    const name = validateName(formData.get("name"), "اسم المريض");
    const phone = normalizeSyrianPhone(formData.get("phone"));
    const notes = validateNotes(formData.get("notes"));
    const allergies = validateNotes(formData.get("allergies"));
    const chronicDiseases = validateNotes(formData.get("chronicDiseases"));
    const medicalNotes = validateNotes(formData.get("medicalNotes"));
    await db.insert(patients).values({ name, phone, notes, allergies, chronicDiseases, medicalNotes })
      .onConflictDoUpdate({ target: patients.phone, set: { name, notes, allergies, chronicDiseases, medicalNotes } });
    revalidatePath("/dashboard/patients");
    revalidatePath("/dashboard");
  });
}

export async function deletePatient(id: number) {
  return run("/dashboard/patients", "تم حذف المريض", async () => {
    const pid = parseId(id, "معرّف المريض");
    await mustExist(db.select({ id: patients.id }).from(patients).where(eq(patients.id, pid)), "المريض غير موجود.");
    await db.delete(appointments).where(eq(appointments.patientId, pid));
    await db.delete(patients).where(eq(patients.id, pid));
    revalidatePath("/dashboard/patients");
    revalidatePath("/dashboard");
  });
}

export async function addDoctor(formData: FormData) {
  return run("/dashboard/doctors", "تم حفظ الطبيب ✅", async () => {
    const name = validateName(formData.get("name"), "اسم الطبيب");
    const specialty = cleanText(formData.get("specialty"), "الاختصاص", 2, 60);
    const phone = optionalSyrianPhone(formData.get("phone"));
    const rawIds = formData.getAll("services");
    if (rawIds.length > 50) throw new ValidationError("عدد الخدمات المختارة كبير جداً.");
    const serviceIds = [...new Set(rawIds.map((v) => parseId(v, "معرّف الخدمة")))];
    if (serviceIds.length) {
      const found = await db.select({ id: services.id }).from(services).where(inArray(services.id, serviceIds));
      if (found.length !== serviceIds.length) throw new ValidationError("إحدى الخدمات المختارة غير موجودة.");
    }
    const [doctor] = await db.insert(doctors).values({ name, specialty, phone }).returning();
    if (serviceIds.length) {
      await db.insert(doctorServices)
        .values(serviceIds.map((serviceId) => ({ doctorId: doctor.id, serviceId })))
        .onConflictDoNothing();
    }
    revalidatePath("/dashboard/doctors");
    revalidatePath("/dashboard");
  });
}

export async function deleteDoctor(id: number) {
  return run("/dashboard/doctors", "تم حذف الطبيب", async () => {
    const did = parseId(id, "معرّف الطبيب");
    await mustExist(db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, did)), "الطبيب غير موجود.");
    await db.delete(slots).where(eq(slots.doctorId, did));
    await db.delete(appointments).where(eq(appointments.doctorId, did));
    await db.delete(doctorServices).where(eq(doctorServices.doctorId, did));
    await db.delete(doctors).where(eq(doctors.id, did));
    revalidatePath("/dashboard/doctors");
    revalidatePath("/dashboard");
  });
}

export async function addService(formData: FormData) {
  return run("/dashboard/services", "تم حفظ الخدمة ✅", async () => {
    const name = validateName(formData.get("name"), "اسم الخدمة");
    const durationMin = parseIntInRange(formData.get("durationMin") ?? "30", "المدة", 5, 480);
    const price = parsePrice(formData.get("price") ?? "0");
    await db.insert(services).values({ name, durationMin, price });
    revalidatePath("/dashboard/services");
    revalidatePath("/dashboard");
  });
}

export async function deleteService(id: number) {
  return run("/dashboard/services", "تم حذف الخدمة", async () => {
    const sid = parseId(id, "معرّف الخدمة");
    await mustExist(db.select({ id: services.id }).from(services).where(eq(services.id, sid)), "الخدمة غير موجودة.");
    const [used] = await db.select({ id: appointments.id }).from(appointments)
      .where(eq(appointments.serviceId, sid)).limit(1);
    if (used) throw new ValidationError("لا يمكن حذف خدمة عليها حجوزات. ألغِ الحجوزات المرتبطة أولاً.");
    await db.delete(doctorServices).where(eq(doctorServices.serviceId, sid));
    await db.delete(services).where(eq(services.id, sid));
    revalidatePath("/dashboard/services");
    revalidatePath("/dashboard");
  });
}

export async function bookManual(formData: FormData) {
  return run("/dashboard/appointments", "تم الحجز ✅", async () => {
    const name = validateName(formData.get("patientName"), "اسم المريض");
    const phone = normalizeSyrianPhone(formData.get("phone"));
    const doctorId = parseId(formData.get("doctorId"), "الطبيب");
    const serviceId = parseId(formData.get("serviceId"), "الخدمة");
    const dateTime = parseFutureDateTime(formData.get("date"), formData.get("time"));
    await mustExist(db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId)), "الطبيب غير موجود.");
    const service = await mustExist(db.select().from(services).where(eq(services.id, serviceId)), "الخدمة غير موجودة.");
    const [offers] = await db.select().from(doctorServices)
      .where(and(eq(doctorServices.doctorId, doctorId), eq(doctorServices.serviceId, serviceId)));
    if (!offers) throw new ValidationError("هذا الطبيب لا يقدّم هذه الخدمة.");
    const [clash] = await db.select({ id: appointments.id }).from(appointments).where(and(
      eq(appointments.doctorId, doctorId), eq(appointments.dateTime, dateTime),
      eq(appointments.status, "confirmed"))).limit(1);
    if (clash) throw new ValidationError("هذا الوقت محجوز أصلاً لهذا الطبيب. اختر وقتاً آخر.");
    const [slot] = await db.select().from(slots)
      .where(and(eq(slots.doctorId, doctorId), eq(slots.dateTime, dateTime)));
    let slotId: number | null = null;
    if (slot) {
      const claimed = await db.update(slots).set({ booked: true })
        .where(and(eq(slots.id, slot.id), eq(slots.booked, false))).returning();
      if (!claimed.length) throw new ValidationError("هذا الوقت محجوز أصلاً. اختر وقتاً آخر.");
      slotId = slot.id;
    }
    const [patient] = await db.insert(patients).values({ name, phone })
      .onConflictDoUpdate({ target: patients.phone, set: { name } }).returning();
    const { hash } = newCancelToken();
    const [appt] = await db.insert(appointments).values({
      patientId: patient.id, doctorId, serviceId, slotId, dateTime, channel: "dashboard",
      price: Math.round(service.price), paid: 0, cancelTokenHash: hash,
    }).returning();
    await notifyOwner("booking", `حجز يدوي جديد #${appt.id}: ${name}`, appt.id);
    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard");
  });
}

const STATUSES = ["confirmed", "cancelled", "done", "no-show"] as const;

export async function setAppointmentStatus(id: number, status: string) {
  return run("/dashboard/appointments", "تم تحديث حالة الحجز", async () => {
    const aid = parseId(id, "معرّف الحجز");
    if (!STATUSES.includes(status as (typeof STATUSES)[number]))
      throw new ValidationError("حالة الحجز غير صالحة.");
    await markNoShows();
    const appt = await mustExist(
      db.select().from(appointments).where(eq(appointments.id, aid)), "الحجز غير موجود.");
    if (status === "no-show") throw new ValidationError("حالة عدم الحضور تُضبط تلقائياً بعد فوات الموعد.");
    if (appt.status === "done" || appt.status === "cancelled")
      throw new ValidationError("هذا الحجز منتهٍ أو ملغى أصلاً ولا يمكن تغيير حالته.");
    if (status === "confirmed") throw new ValidationError("الحجز مؤكد أصلاً.");
    await db.update(appointments).set({ status }).where(eq(appointments.id, aid));
    if (appt.slotId && status === "cancelled")
      await db.update(slots).set({ booked: false }).where(eq(slots.id, appt.slotId));
    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard");
  });
}

export async function cancelAppointment(id: number) {
  return setAppointmentStatus(id, "cancelled");
}

export async function generateSlots(formData: FormData) {
  return run("/dashboard/slots", "تم توليد الأوقات ✅", async () => {
    const doctorId = parseId(formData.get("doctorId"), "الطبيب");
    const { str: startStr, date: start } = parseDate(formData.get("startDate"), "تاريخ البداية");
    const { date: end } = parseDate(formData.get("endDate"), "تاريخ النهاية");
    const from = parseTime(formData.get("fromTime"), "وقت البداية");
    const to = parseTime(formData.get("toTime"), "وقت النهاية");
    const stepMin = parseIntInRange(formData.get("stepMin") ?? "30", "الخطوة الزمنية", 5, 240);
    await mustExist(db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId)), "الطبيب غير موجود.");
    if (startStr < damascusToday()) throw new ValidationError("تاريخ البداية في الماضي.");
    if (end < start) throw new ValidationError("تاريخ النهاية قبل تاريخ البداية.");
    const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
    if (days > 90) throw new ValidationError("الفترة القصوى 90 يوماً في المرة الواحدة.");
    const fromMin = from.h * 60 + from.m, toMin = to.h * 60 + to.m;
    if (toMin <= fromMin) throw new ValidationError("وقت النهاية يجب أن يكون بعد وقت البداية.");
    const perDay = Math.floor((toMin - fromMin) / stepMin);
    if (perDay * days > 5000) throw new ValidationError("عدد الأوقات المطلوب كبير جداً (الحد 5000).");
    const now = Date.now();
    const values: { doctorId: number; dateTime: Date }[] = [];
    for (let d = 0; d < days; d++) {
      const day = new Date(start); day.setDate(day.getDate() + d);
      const dayStr = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
      for (let t = fromMin; t < toMin; t += stepMin) {
        const timeStr = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
        const dt = damascusToUtc(dayStr, timeStr);
        if (dt.getTime() > now) values.push({ doctorId, dateTime: dt });
      }
    }
    for (let i = 0; i < values.length; i += 200)
      await db.insert(slots).values(values.slice(i, i + 200)).onConflictDoNothing();
    revalidatePath("/dashboard/slots");
  });
}

export async function deleteSlot(id: number) {
  return run("/dashboard/slots", "تم حذف الوقت", async () => {
    const sid = parseId(id, "معرّف الوقت");
    const slot = await mustExist(db.select().from(slots).where(eq(slots.id, sid)), "الوقت غير موجود.");
    if (slot.booked) throw new ValidationError("لا يمكن حذف وقت محجوز. ألغِ الحجز أولاً.");
    await db.delete(slots).where(eq(slots.id, sid));
    revalidatePath("/dashboard/slots");
  });
}

export async function updatePatient(id: number, formData: FormData) {
  return run(`/dashboard/patients/${id}`, "تم حفظ ملف المريض ✅", async () => {
    const pid = parseId(id, "معرّف المريض");
    await mustExist(db.select({ id: patients.id }).from(patients).where(eq(patients.id, pid)), "المريض غير موجود.");
    const name = validateName(formData.get("name"), "اسم المريض");
    const phone = normalizeSyrianPhone(formData.get("phone"));
    const [clash] = await db.select({ id: patients.id }).from(patients).where(eq(patients.phone, phone));
    if (clash && clash.id !== pid) throw new ValidationError("رقم الهاتف مستخدم لمريض آخر.");
    await db.update(patients).set({
      name, phone,
      notes: validateNotes(formData.get("notes")),
      allergies: validateNotes(formData.get("allergies")),
      chronicDiseases: validateNotes(formData.get("chronicDiseases")),
      medicalNotes: validateNotes(formData.get("medicalNotes")),
    }).where(eq(patients.id, pid));
    revalidatePath(`/dashboard/patients/${pid}`);
    revalidatePath("/dashboard/patients");
  });
}

export async function recordPayment(id: number, formData: FormData) {
  return run("/dashboard/appointments", "تم تسجيل الدفعة ✅", async () => {
    const aid = parseId(id, "معرّف الحجز");
    const amount = parseMoney(formData.get("amount"), "المبلغ");
    const mode = formData.get("mode");
    if (mode !== "add" && mode !== "set") throw new ValidationError("نوع العملية غير صالح.");
    const appt = await mustExist(db.select().from(appointments).where(eq(appointments.id, aid)), "الحجز غير موجود.");
    const paid = mode === "add" ? appt.paid + amount : amount;
    if (paid > appt.price)
      throw new ValidationError(`المدفوع لا يتجاوز السعر (${appt.price} ل.س). المتبقي الحالي ${appt.price - appt.paid} ل.س.`);
    await db.update(appointments).set({ paid }).where(eq(appointments.id, aid));
    revalidatePath("/dashboard/appointments");
    revalidatePath("/dashboard/reports");
  });
}

export async function saveSettings(formData: FormData) {
  return run("/dashboard/slots", "تم حفظ إعدادات الدوام وتوليد الأوقات ✅", async () => {
    const workStart = parseTime(formData.get("workStart"), "وقت بداية الدوام").str;
    const workEnd = parseTime(formData.get("workEnd"), "وقت نهاية الدوام").str;
    if (workEnd <= workStart) throw new ValidationError("نهاية الدوام يجب أن تكون بعد بدايته.");
    const slotMinutes = parseIntInRange(formData.get("slotMinutes"), "مدة الموعد", 5, 240);
    const dayOff = parseIntInRange(formData.get("dayOff"), "يوم العطلة", 0, 6);
    const horizonDays = parseIntInRange(formData.get("horizonDays"), "أفق التوليد", 1, 60);
    await db.insert(clinicSettings)
      .values({ id: 1, workStart, workEnd, slotMinutes, dayOff, horizonDays })
      .onConflictDoUpdate({ target: clinicSettings.id, set: { workStart, workEnd, slotMinutes, dayOff, horizonDays } });
    // تنظيف الأوقات المستقبلية غير المحجوزة ثم إعادة التوليد بالإعدادات الجديدة
    await db.delete(slots).where(and(eq(slots.booked, false), gt(slots.dateTime, new Date())));
    await ensureAutoSlots(true);
    revalidatePath("/dashboard/slots");
  });
}

export async function convertWaitlist(id: number, formData: FormData) {
  return run("/dashboard/waitlist", "تم تحويل الانتظار إلى حجز ✅", async () => {
    const wid = parseId(id, "معرّف الانتظار");
    const slotId = parseId(formData.get("slotId"), "الوقت");
    const entry = await mustExist(db.select().from(waitlist).where(eq(waitlist.id, wid)), "طلب الانتظار غير موجود.");
    if (entry.status !== "waiting") throw new ValidationError("هذا الطلب عولج أصلاً.");
    if (!entry.serviceId) throw new ValidationError("طلب الانتظار بلا خدمة محددة.");
    const slot = await mustExist(db.select().from(slots).where(eq(slots.id, slotId)), "الوقت غير موجود.");
    if (slot.dateTime.getTime() <= Date.now()) throw new ValidationError("هذا الوقت مضى.");
    const service = await mustExist(db.select().from(services).where(eq(services.id, entry.serviceId)), "الخدمة غير موجودة.");
    const claimed = await db.update(slots).set({ booked: true })
      .where(and(eq(slots.id, slotId), eq(slots.booked, false))).returning();
    if (!claimed.length) throw new ValidationError("هذا الوقت حُجز للتو، اختر غيره.");
    const [patient] = await db.insert(patients).values({ name: entry.name, phone: entry.phone })
      .onConflictDoUpdate({ target: patients.phone, set: { name: entry.name } }).returning();
    const { hash } = newCancelToken();
    const [appt] = await db.insert(appointments).values({
      patientId: patient.id, doctorId: slot.doctorId, serviceId: entry.serviceId,
      slotId, dateTime: slot.dateTime, channel: "dashboard",
      price: Math.round(service.price), paid: 0, cancelTokenHash: hash,
    }).returning();
    await db.update(waitlist).set({ status: "booked" }).where(eq(waitlist.id, wid));
    await notifyOwner("booking", `حجز من قائمة الانتظار #${appt.id}: ${entry.name}`, appt.id);
    revalidatePath("/dashboard/waitlist");
    revalidatePath("/dashboard/appointments");
  });
}

export async function deleteWaitlist(id: number) {
  return run("/dashboard/waitlist", "تم حذف طلب الانتظار", async () => {
    const wid = parseId(id, "معرّف الانتظار");
    await db.update(waitlist).set({ status: "removed" }).where(eq(waitlist.id, wid));
    revalidatePath("/dashboard/waitlist");
  });
}

export async function markNotificationsRead() {
  return run("/dashboard", "تم تعليم الإشعارات كمقروءة", async () => {
    await db.update(notifications).set({ read: true }).where(eq(notifications.read, false));
    revalidatePath("/dashboard");
  });
}
