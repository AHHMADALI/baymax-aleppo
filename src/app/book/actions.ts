"use server";
import { db } from "@/lib/db";
import { doctors, services, patients, slots, appointments, doctorServices, waitlist } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { ValidationError, validateName, normalizeSyrianPhone, parseId, parseDate } from "@/lib/validate";
import { newCancelToken } from "@/lib/booking";
import { notifyOwner } from "@/lib/clinic";
import { formatDamascusDateTime } from "@/lib/time";

async function run(fn: () => Promise<string>): Promise<never> {
  let target: string;
  try {
    target = await fn();
  } catch (e) {
    if (e instanceof ValidationError) redirect(`/book?error=${encodeURIComponent(e.message)}`);
    console.error("public booking error", e);
    redirect(`/book?error=${encodeURIComponent("حدث خطأ غير متوقع، حاول مجدداً.")}`);
  }
  redirect(target);
}

/** حجز عام من صفحة الأوقات — القفل ذري على السيرفر ضد الحجز المزدوج */
export async function publicBook(formData: FormData) {
  return run(async () => {
    const name = validateName(formData.get("name"), "الاسم");
    const phone = normalizeSyrianPhone(formData.get("phone"));
    const slotId = parseId(formData.get("slotId"), "الوقت");
    const serviceId = parseId(formData.get("serviceId"), "الخدمة");
    const slot = (await db.select().from(slots).where(eq(slots.id, slotId)))[0];
    if (!slot) throw new ValidationError("الوقت غير موجود.");
    if (slot.dateTime.getTime() <= Date.now()) throw new ValidationError("هذا الوقت مضى، اختر وقتاً قادماً.");
    const service = (await db.select().from(services).where(eq(services.id, serviceId)))[0];
    if (!service) throw new ValidationError("الخدمة غير موجودة.");
    const [offers] = await db.select().from(doctorServices)
      .where(and(eq(doctorServices.doctorId, slot.doctorId), eq(doctorServices.serviceId, serviceId)));
    if (!offers) throw new ValidationError("هذا الطبيب لا يقدّم هذه الخدمة.");
    const claimed = await db.update(slots).set({ booked: true })
      .where(and(eq(slots.id, slotId), eq(slots.booked, false))).returning();
    if (!claimed.length) throw new ValidationError("هذا الوقت حُجز للتو، اختر وقتاً أخضر آخر.");
    const [patient] = await db.insert(patients).values({ name, phone })
      .onConflictDoUpdate({ target: patients.phone, set: { name } }).returning();
    const { token, hash } = newCancelToken();
    const [appt] = await db.insert(appointments).values({
      patientId: patient.id, doctorId: slot.doctorId, serviceId, slotId,
      dateTime: slot.dateTime, channel: "web",
      price: Math.round(service.price), paid: 0, cancelTokenHash: hash,
    }).returning();
    await notifyOwner("booking",
      `حجز جديد من الموقع #${appt.id}: ${name} — ${service.name} — ${formatDamascusDateTime(slot.dateTime)}`, appt.id);
    return `/book?ok=${encodeURIComponent(`تم الحجز ✅ موعدك ${formatDamascusDateTime(slot.dateTime)}`)}&cancel=${token}`;
  });
}

/** تسجيل بقائمة الانتظار عند امتلاء الأوقات */
export async function joinWaitlist(formData: FormData) {
  return run(async () => {
    const name = validateName(formData.get("name"), "الاسم");
    const phone = normalizeSyrianPhone(formData.get("phone"));
    const doctorRaw = formData.get("doctorId");
    const serviceRaw = formData.get("serviceId");
    const doctorId = doctorRaw ? parseId(doctorRaw, "الطبيب") : null;
    const serviceId = serviceRaw ? parseId(serviceRaw, "الخدمة") : null;
    if (doctorId && !(await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.id, doctorId)))[0])
      throw new ValidationError("الطبيب غير موجود.");
    if (serviceId && !(await db.select({ id: services.id }).from(services).where(eq(services.id, serviceId)))[0])
      throw new ValidationError("الخدمة غير موجودة.");
    let preferredDate: string | null = null;
    const pd = formData.get("preferredDate");
    if (typeof pd === "string" && pd) preferredDate = parseDate(pd, "التاريخ المفضل").str;
    const [existing] = await db.select({ id: waitlist.id }).from(waitlist)
      .where(and(eq(waitlist.phone, phone), eq(waitlist.status, "waiting")));
    if (existing) throw new ValidationError("أنت مسجل بقائمة الانتظار أصلاً، سنتصل بك عند فراغ وقت.");
    await db.insert(waitlist).values({ name, phone, doctorId, serviceId, preferredDate });
    await notifyOwner("waitlist", `طلب انتظار جديد: ${name}`);
    return `/book?ok=${encodeURIComponent("تم تسجيلك بقائمة الانتظار ✅ سنتصل بك عند فراغ وقت.")}`;
  });
}
