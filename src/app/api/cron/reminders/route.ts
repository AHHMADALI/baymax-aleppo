import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/ensure-db";
import { runReminders } from "@/lib/reminders";
import { timingSafeEqualStr } from "@/lib/validate";

/* يُستدعى دورياً من خدمة cron خارجية مع ترويسة x-cron-secret */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "غير مهيّأ" }, { status: 503 });
  if (!timingSafeEqualStr(req.headers.get("x-cron-secret") ?? "", secret))
    return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });
  await ensureDb();
  const result = await runReminders();
  return NextResponse.json({ ok: true, ...result });
}
