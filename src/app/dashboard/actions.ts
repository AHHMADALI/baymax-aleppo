"use server";
import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireUser, audit } from "@/lib/auth/session";
import { clinicDateTime } from "@/lib/time";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export async function addPatient(formData: FormData) {
  await requireUser(["owner", "admin", "receptionist"]);
  await db.patient.create({
    data: {
      name: String(formData.get("name")),
      phone: String(formData.get("phone")),
      notes: String(formData.get("notes") || "") || null,
    },
  });
  await audit("create", "patient");
  revalidatePath("/dashboard");
}

export async function deletePatient(id: number) {
  await requireUser(["owner", "admin", "receptionist"]);
  if (await db.appointment.count({ where: { patientId: id } })) throw new Error("لا يمكن حذف مريض لديه سجل مواعيد؛ احتفظ بالسجل لأغراض التوثيق.");
  if (await db.clinicalFile.count({ where: { patientId: id } }) || await db.treatmentPlan.count({ where: { patientId: id } })) throw new Error("لا يمكن حذف مريض لديه ملفات طبية أو خطة علاجية محفوظة.");
  await db.patient.delete({ where: { id } });
  await audit("delete", "patient", id);
  revalidatePath("/dashboard/patients");
}

export async function addDoctor(formData: FormData) {
  await requireUser(["owner", "admin", "receptionist"]);
  const serviceIds = formData.getAll("services").map(Number).filter((id) => Number.isSafeInteger(id) && id > 0);
  const image = formData.get("image");
  let imageUrl: string | null = null;
  if (image instanceof File && image.size > 0) {
    const allowed = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);
    const extension = allowed.get(image.type);
    if (!extension || image.size > 2 * 1024 * 1024) throw new Error("صورة الطبيب يجب أن تكون JPG أو PNG أو WEBP وبحجم لا يتجاوز 2MB.");
    const directory = path.join(process.cwd(), "public", "uploads", "doctors");
    await mkdir(directory, { recursive: true });
    const filename = `${randomUUID()}.${extension}`;
    await writeFile(path.join(directory, filename), Buffer.from(await image.arrayBuffer()));
    imageUrl = `/uploads/doctors/${filename}`;
  }
  await db.doctor.create({
    data: {
      name: String(formData.get("name") || "").trim(),
      specialty: String(formData.get("specialty") || "").trim(),
      phone: String(formData.get("phone") || "").trim() || null,
      imageUrl,
      services: { connect: serviceIds.map((id) => ({ id })) },
    },
  });
  await audit("create", "doctor");
  revalidatePath("/dashboard/doctors");
  revalidatePath("/");
}

export async function deleteDoctor(id: number) {
  await requireUser(["owner", "admin", "receptionist"]);
  if (await db.appointment.count({ where: { doctorId: id } })) throw new Error("لا يمكن حذف طبيب لديه سجل مواعيد.");
  await db.slot.deleteMany({ where: { doctorId: id, booked: false } });
  await db.doctor.delete({ where: { id } });
  await audit("delete", "doctor", id);
  revalidatePath("/dashboard/doctors");
}

export async function addService(formData: FormData) {
  await requireUser(["owner", "admin", "receptionist"]);
  await db.service.create({
    data: {
      name: String(formData.get("name")),
      durationMin: Number(formData.get("durationMin") || 30),
      price: Number(formData.get("price") || 0),
    },
  });
  await audit("create", "service");
  revalidatePath("/dashboard");
}

export async function deleteService(id: number) {
  await requireUser(["owner", "admin", "receptionist"]);
  if (await db.appointment.count({ where: { serviceId: id } })) throw new Error("لا يمكن حذف خدمة مرتبطة بسجل مواعيد.");
  await db.service.delete({ where: { id } });
  await audit("delete", "service", id);
  revalidatePath("/dashboard/services");
}

export async function bookManual(formData: FormData) {
  await requireUser(["owner", "admin", "receptionist"]);
  const patientPhone = String(formData.get("phone") || "").replace(/\s/g, "");
  const patientName = String(formData.get("patientName") || "").trim();
  const doctorId = Number(formData.get("doctorId"));
  const serviceId = Number(formData.get("serviceId"));
  const date = String(formData.get("date") || "");
  const time = String(formData.get("time") || "");
  if (!patientName || patientName.length > 100 || !/^\+?\d{7,15}$/.test(patientPhone) || !Number.isInteger(doctorId) || !Number.isInteger(serviceId) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Invalid appointment details");
  const dateTime = await clinicDateTime(date, time);
  if (Number.isNaN(dateTime.getTime()) || dateTime.getTime() < Date.now()) throw new Error("Appointment must be in the future");
  await db.$transaction(async (tx) => {
    const doctor = await tx.doctor.findUnique({ where: { id: doctorId }, include: { services: { where: { id: serviceId } } } });
    if (!doctor || !doctor.services.length) throw new Error("Doctor does not provide this service");
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`${doctorId}:${dateTime.toISOString()}`}))`;
    const conflict = await tx.appointment.findFirst({ where: { doctorId, dateTime, status: { not: "cancelled" } } });
    if (conflict) throw new Error("This doctor already has an appointment at that time");
    const slot = await tx.slot.findUnique({ where: { doctorId_dateTime: { doctorId, dateTime } } });
    if (slot?.booked) throw new Error("This slot is already booked");
    if (slot) await tx.slot.updateMany({ where: { id: slot.id, booked: false }, data: { booked: true } });
    const patient = await tx.patient.upsert({ where: { phone: patientPhone }, update: { name: patientName }, create: { name: patientName, phone: patientPhone } });
    await tx.appointment.create({ data: { patientId: patient.id, doctorId, serviceId, dateTime, slotId: slot?.id, channel: "dashboard" } });
  });
  await audit("create", "appointment");
  revalidatePath("/dashboard/appointments");
}

export async function setAppointmentStatus(id: number, status: string) {
  await requireUser(["owner", "admin", "receptionist"]);
  if (!["confirmed", "cancelled", "done"].includes(status)) throw new Error("Invalid appointment status");
  const appt = await db.appointment.update({ where: { id }, data: { status } });
  await audit("update-status", "appointment", id, status);
  if (appt.slotId) {
    await db.slot.update({ where: { id: appt.slotId }, data: { booked: status !== "cancelled" } });
    if (status === "cancelled") await db.appointment.update({ where: { id }, data: { slotId: null } });
  }
  revalidatePath("/dashboard/appointments");
  revalidatePath("/dashboard");
}

export async function cancelAppointment(id: number) {
  await requireUser(["owner", "admin", "receptionist"]);
  await setAppointmentStatus(id, "cancelled");
}

/* توليد أوقات متاحة لطبيب خلال فترة — حسب أوقات الدوام */
export async function generateSlots(formData: FormData) {
  await requireUser(["owner", "admin", "receptionist"]);
  const doctorId = Number(formData.get("doctorId"));
  const start = new Date(String(formData.get("startDate")));
  const end = new Date(String(formData.get("endDate")));
  const from = String(formData.get("fromTime"));   // "10:00"
  const to = String(formData.get("toTime"));       // "14:00"
  const stepMin = Number(formData.get("stepMin") || 30);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to) || to <= from || (end.getTime() - start.getTime()) / 86400000 > 90) throw new Error("Invalid time range or date range (maximum 90 days)");
  if (!Number.isInteger(doctorId) || doctorId < 1 || isNaN(start.getTime()) || isNaN(end.getTime()) || end.getTime() < start.getTime() || !Number.isInteger(stepMin) || stepMin < 5 || stepMin > 240) throw new Error("Invalid slot generation parameters");
  let created = 0;
  const cursor = new Date(`${String(formData.get("startDate"))}T00:00:00.000Z`);
  const finalDate = new Date(`${String(formData.get("endDate"))}T00:00:00.000Z`);
  for (; cursor.getTime() <= finalDate.getTime(); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
    const day = cursor.toISOString().slice(0, 10);
    const [fh, fm] = from.split(":").map(Number);
    const [th, tm] = to.split(":").map(Number);
    for (let minute = fh * 60 + fm; minute < th * 60 + tm; minute += stepMin) {
      const slotTime = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
      const dateTime = await clinicDateTime(day, slotTime);
      try { await db.slot.create({ data: { doctorId, dateTime } }); created++; }
      catch { /* slot already exists */ }
    }
  }
  revalidatePath("/dashboard/slots");
  return created;
}

export async function deleteSlot(id: number) {
  await requireUser(["owner", "admin", "receptionist"]);
  await db.slot.delete({ where: { id, booked: false } });
  await audit("delete", "slot", id);
  revalidatePath("/dashboard/slots");
}
