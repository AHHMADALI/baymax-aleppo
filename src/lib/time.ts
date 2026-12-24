import { fromZonedTime, formatInTimeZone } from "date-fns-tz";
import { db } from "@/lib/db";
export async function getClinicTimeZone() {
  const settings = await db.clinicSettings.findUnique({ where: { id: 1 }, select: { timezone: true } });
  return settings?.timezone || process.env.NEXT_PUBLIC_CLINIC_TIMEZONE || "Asia/Damascus";
}
export async function clinicDateTime(date: string, time: string) {
  const timezone = await getClinicTimeZone();
  return fromZonedTime(`${date}T${time}:00`, timezone);
}
export async function clinicDayBounds(date: string) {
  const cursor = new Date(`${date}T00:00:00.000Z`);
  if (Number.isNaN(cursor.getTime())) throw new Error("Invalid clinic date");
  const next = new Date(cursor); next.setUTCDate(next.getUTCDate() + 1);
  const timezone = await getClinicTimeZone();
  return { start: fromZonedTime(`${date}T00:00:00`, timezone), end: fromZonedTime(`${next.toISOString().slice(0,10)}T00:00:00`, timezone) };
}
export async function clinicToday() {
  const timezone = await getClinicTimeZone();
  return formatInTimeZone(new Date(), timezone, "yyyy-MM-dd");
}
export async function formatClinicDateTime(date: Date, pattern = "yyyy-MM-dd HH:mm") {
  return formatInTimeZone(date, await getClinicTimeZone(), pattern);
}
export async function formatClinicTime(date: Date) {
  return formatInTimeZone(date, await getClinicTimeZone(), "HH:mm");
}
