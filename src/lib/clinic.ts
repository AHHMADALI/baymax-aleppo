import { db } from "./db";
import { doctors, slots, clinicSettings, notifications } from "./schema";
import { eq } from "drizzle-orm";
import { damascusToday, damascusToUtc } from "./time";

export interface Settings {
  workStart: string; workEnd: string; slotMinutes: number; dayOff: number; horizonDays: number;
}
export const DEFAULT_SETTINGS: Settings = {
  workStart: "10:00", workEnd: "21:00", slotMinutes: 30, dayOff: 5, horizonDays: 30,
};
export const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

export async function getSettings(): Promise<Settings> {
  const [row] = await db.select().from(clinicSettings).where(eq(clinicSettings.id, 1));
  if (row) return row;
  await db.insert(clinicSettings).values({ id: 1, ...DEFAULT_SETTINGS }).onConflictDoNothing();
  return DEFAULT_SETTINGS;
}

let lastAutoRun = 0;
/**
 * توليد تلقائي للأوقات: كل يوم من وقت الدوام لنهايته عدا يوم العطلة،
 * لأفق الأيام القادمة، بلا تكرار (UNIQUE + onConflictDoNothing) وبلا أوقات ماضية.
 */
export async function ensureAutoSlots(force = false): Promise<number> {
  if (!force && Date.now() - lastAutoRun < 6 * 3600 * 1000) return 0;
  lastAutoRun = Date.now();
  const cfg = await getSettings();
  const allDoctors = await db.select({ id: doctors.id }).from(doctors);
  if (!allDoctors.length) return 0;
  const [fy, fm, fd] = damascusToday().split("-").map(Number);
  const [sh, sm] = cfg.workStart.split(":").map(Number);
  const [eh, em] = cfg.workEnd.split(":").map(Number);
  const startMin = sh * 60 + sm, endMin = eh * 60 + em;
  const now = Date.now();
  const values: { doctorId: number; dateTime: Date }[] = [];
  for (let d = 0; d < cfg.horizonDays; d++) {
    const day = new Date(Date.UTC(fy, fm - 1, fd + d));
    if (day.getUTCDay() === cfg.dayOff) continue; // يوم العطلة
    const dayStr = day.toISOString().slice(0, 10);
    for (let t = startMin; t + cfg.slotMinutes <= endMin; t += cfg.slotMinutes) {
      const timeStr = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
      const dt = damascusToUtc(dayStr, timeStr);
      if (dt.getTime() <= now) continue;
      for (const doc of allDoctors) values.push({ doctorId: doc.id, dateTime: dt });
    }
  }
  let created = 0;
  for (let i = 0; i < values.length; i += 200) {
    const inserted = await db.insert(slots).values(values.slice(i, i + 200))
      .onConflictDoNothing().returning({ id: slots.id });
    created += inserted.length;
  }
  return created;
}

/** إشعار داخلي للمالك + محاولة تلغرام إن كان الربط مهيّأً */
export async function notifyOwner(type: string, message: string, appointmentId?: number) {
  try {
    await db.insert(notifications).values({ type, message, appointmentId: appointmentId ?? null });
  } catch (e) { console.error("notification error", e); }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const ownerChat = process.env.TELEGRAM_OWNER_CHAT_ID;
  if (token && ownerChat) {
    try {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: ownerChat, text: message }),
      });
    } catch (e) { console.error("owner telegram notify error", e); }
  }
}
