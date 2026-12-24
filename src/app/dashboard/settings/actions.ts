"use server";
import { db } from "@/lib/db";
import { requireUser, audit } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
export async function saveClinicSettings(formData: FormData) {
  await requireUser(["owner", "admin"]);
  const data = { phone: String(formData.get("phone") || "").trim(), address: String(formData.get("address") || "").trim(), mapUrl: String(formData.get("mapUrl") || "").trim(), timezone: String(formData.get("timezone") || "Asia/Damascus").trim() };
  if (data.mapUrl && !/^https:\/\//.test(data.mapUrl)) throw new Error("Invalid clinic settings");
  await db.clinicSettings.upsert({ where: { id: 1 }, update: data, create: { id: 1, clinicName: process.env.NEXT_PUBLIC_CLINIC_NAME || "عيادة الشفاء", tagline: process.env.NEXT_PUBLIC_CLINIC_TAGLINE || "رعاية متكاملة لابتسامتك", ...data } });
  await audit("update", "clinic-settings");
  revalidatePath("/dashboard"); revalidatePath("/");
}
export async function saveWorkingHours(formData: FormData) {
  await requireUser(["owner", "admin"]);
  for (let weekday = 0; weekday < 7; weekday++) {
    const isOpen = formData.get(`open-${weekday}`) === "on";
    const startTime = String(formData.get(`start-${weekday}`) || "09:00");
    const endTime = String(formData.get(`end-${weekday}`) || "17:00");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || endTime <= startTime) throw new Error("Invalid working hours");
    await db.workingHour.upsert({ where: { weekday }, update: { isOpen, startTime, endTime }, create: { weekday, isOpen, startTime, endTime } });
  }
  await audit("update", "working-hours");
  revalidatePath("/"); revalidatePath("/dashboard/settings");
}
