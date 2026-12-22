"use server";
import { db } from "@/lib/db";
import { doctors, services, patients, slots, appointments, doctorServices } from "@/lib/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function addPatient(formData: FormData) {
  await db.insert(patients).values({
    name: String(formData.get("name")),
    phone: String(formData.get("phone")),
    notes: String(formData.get("notes") || "") || null,
  });
  revalidatePath("/dashboard");
}

export async function deletePatient(id: number) {
  await db.delete(appointments).where(eq(appointments.patientId, id));
  await db.delete(patients).where(eq(patients.id, id));
  revalidatePath("/dashboard/patients");
}

export async function addDoctor(formData: FormData) {
  const serviceIds = formData.getAll("services").map(Number);
  const [doctor] = await db.insert(doctors).values({
    name: String(formData.get("name")),
    specialty: String(formData.get("specialty")),
    phone: String(formData.get("phone") || "") || null,
  }).returning();
  if (serviceIds.length) {
    await db.insert(doctorServices)
      .values(serviceIds.map((serviceId) => ({ doctorId: doctor.id, serviceId })))
      .onConflictDoNothing();
  }
  revalidatePath("/dashboard");
}

export async function deleteDoctor(id: number) {
  await db.delete(slots).where(eq(slots.doctorId, id));
  await db.delete(appointments).where(eq(appointments.doctorId, id));
  await db.delete(doctorServices).where(eq(doctorServices.doctorId, id));
  await db.delete(doctors).where(eq(doctors.id, id));
  revalidatePath("/dashboard/doctors");
}

export async function addService(formData: FormData) {
  await db.insert(services).values({
    name: String(formData.get("name")),
    durationMin: Number(formData.get("durationMin") || 30),
    price: Number(formData.get("price") || 0),
  });
  revalidatePath("/dashboard");
}

export async function deleteService(id: number) {
  await db.delete(doctorServices).where(eq(doctorServices.serviceId, id));
  await db.delete(services).where(eq(services.id, id));
  revalidatePath("/dashboard/services");
}

export async function bookManual(formData: FormData) {
  const patientPhone = String(formData.get("phone"));
  const [patient] = await db.insert(patients)
    .values({ name: String(formData.get("patientName")), phone: patientPhone })
    .onConflictDoUpdate({ target: patients.phone, set: { name: String(formData.get("patientName")) } })
    .returning();
  const dateTime = new Date(`${formData.get("date")}T${formData.get("time")}:00`);
  await db.insert(appointments).values({
    patientId: patient.id,
    doctorId: Number(formData.get("doctorId")),
    serviceId: Number(formData.get("serviceId")),
    dateTime,
    channel: "dashboard",
  });
  revalidatePath("/dashboard/appointments");
}

export async function setAppointmentStatus(id: number, status: string) {
  const [appt] = await db.update(appointments).set({ status })
    .where(eq(appointments.id, id)).returning();
  if (appt?.slotId) {
    await db.update(slots).set({ booked: status === "confirmed" })
      .where(eq(slots.id, appt.slotId));
  }
  revalidatePath("/dashboard/appointments");
  revalidatePath("/dashboard");
}

export async function cancelAppointment(id: number) {
  await setAppointmentStatus(id, "cancelled");
}

/* توليد أوقات متاحة لطبيب خلال فترة — حسب أوقات الدوام */
export async function generateSlots(formData: FormData) {
  const doctorId = Number(formData.get("doctorId"));
  const start = new Date(String(formData.get("startDate")));
  const end = new Date(String(formData.get("endDate")));
  const from = String(formData.get("fromTime"));   // "10:00"
  const to = String(formData.get("toTime"));       // "14:00"
  const stepMin = Number(formData.get("stepMin") || 30);
  let created = 0;
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const [fh, fm] = from.split(":").map(Number);
    const [th, tm] = to.split(":").map(Number);
    for (let t = new Date(d).setHours(fh, fm, 0, 0);
         t < new Date(d).setHours(th, tm, 0, 0);
         t += stepMin * 60000) {
      try {
        const inserted = await db.insert(slots)
          .values({ doctorId, dateTime: new Date(t) })
          .onConflictDoNothing().returning();
        if (inserted.length) created++;
      } catch { /* الوقت موجود مسبقاً — نتجاوزه */ }
    }
  }
  revalidatePath("/dashboard/slots");
  void created;
}

export async function deleteSlot(id: number) {
  await db.delete(slots).where(eq(slots.id, id));
  revalidatePath("/dashboard/slots");
}
