import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { confirmAppointment } from "@/lib/booking";

// Public landing-page booking: creates a real appointment in the clinic
// system (same engine as chat/Telegram/WhatsApp/dashboard), channel "chatbot".
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(7).max(20).regex(/^[+0-9\s-]+$/),
  serviceId: z.number().int().positive(),
  doctorId: z.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
});

const buckets = new Map<string, { count: number; resetAt: number }>();

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now();
  const bucket = buckets.get(ip);
  if (bucket && bucket.resetAt > now && bucket.count >= 10)
    return NextResponse.json({ error: "محاولات كثيرة، حاول بعد قليل." }, { status: 429 });
  if (!bucket || bucket.resetAt <= now) buckets.set(ip, { count: 1, resetAt: now + 60_000 });
  else bucket.count++;

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "تأكد من تعبئة الاسم ورقم الهاتف والخدمة والطبيب والتاريخ والوقت." }, { status: 400 });

  try {
    const appt = await confirmAppointment({ step: "CONFIRM", ...parsed.data }, "chatbot");
    return NextResponse.json({
      ok: true,
      appointmentId: appt.id,
      message: `تم استلام حجزك يا ${parsed.data.name} بتاريخ ${parsed.data.date} الساعة ${parsed.data.time}. سنؤكد الموعد قريباً.`,
    });
  } catch {
    return NextResponse.json(
      { error: "هذا الموعد غير متاح حالياً. جرّب وقتاً آخر ضمن أوقات الدوام (الاثنين–الجمعة، 10:00–16:30) أو احجز عبر مساعد الحجز بالأسفل." },
      { status: 409 },
    );
  }
}
