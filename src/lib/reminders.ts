import { db } from "./db";
import { appointments, doctors, services, patients } from "./schema";
import { and, eq, gte, isNull, lte } from "drizzle-orm";
import { formatDamascusDateTime } from "./time";
import { notifyOwner } from "./clinic";

/**
 * تذكير قبل الموعد بساعتين. يُستدعى من cron endpoint محمي بسر،
 * أو عند فتح الداش بورد. الإرسال الفعلي يحتاج إعداد تلغرام/واتساب؛
 * بدون إعداد يُسجَّل إشعار داخلي فقط ولا يُرسل شيء.
 */
export async function runReminders(): Promise<{ checked: number; reminded: number }> {
  const now = Date.now();
  const from = new Date(now + 105 * 60000);
  const to = new Date(now + 135 * 60000);
  const rows = await db
    .select({ appointment: appointments, doctor: doctors, service: services, patient: patients })
    .from(appointments)
    .innerJoin(doctors, eq(appointments.doctorId, doctors.id))
    .innerJoin(services, eq(appointments.serviceId, services.id))
    .innerJoin(patients, eq(appointments.patientId, patients.id))
    .where(and(eq(appointments.status, "confirmed"),
      gte(appointments.dateTime, from), lte(appointments.dateTime, to),
      isNull(appointments.reminderSentAt)));
  let reminded = 0;
  for (const r of rows) {
    const text = `تذكير: موعدك اليوم ${formatDamascusDateTime(r.appointment.dateTime)} عند د. ${r.doctor.name} — ${r.service.name}. نراك قريباً 🏥`;
    let sent = false;
    const tgToken = process.env.TELEGRAM_BOT_TOKEN;
    if (r.appointment.channel === "telegram" && tgToken && r.appointment.contactRef) {
      try {
        const res = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: r.appointment.contactRef, text }),
        });
        sent = res.ok;
      } catch (e) { console.error("reminder telegram error", e); }
    }
    const waSid = process.env.WHATSAPP_ACCOUNT_SID;
    const waToken = process.env.WHATSAPP_AUTH_TOKEN;
    const waFrom = process.env.WHATSAPP_FROM;
    if (!sent && r.appointment.channel === "whatsapp" && waSid && waToken && waFrom && r.appointment.contactRef) {
      try {
        const twilio = (await import("twilio")).default;
        await twilio(waSid, waToken).messages.create({
          from: waFrom, to: `whatsapp:${r.appointment.contactRef}`, body: text,
        });
        sent = true;
      } catch (e) { console.error("reminder whatsapp error", e); }
    }
    await notifyOwner("reminder",
      `تذكير موعد #${r.appointment.id} (${r.patient.name}) ${sent ? "أُرسل" : "سُجّل داخلياً — لا قناة إرسال مهيّأة"}`,
      r.appointment.id);
    await db.update(appointments).set({ reminderSentAt: new Date() })
      .where(eq(appointments.id, r.appointment.id));
    reminded++;
  }
  return { checked: rows.length, reminded };
}
