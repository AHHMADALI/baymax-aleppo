import { NextRequest, NextResponse } from "next/server";
import { handleMessage } from "@/lib/booking";
import { Telegraf } from "telegraf";

const token = process.env.TELEGRAM_BOT_TOKEN!;
const bot = token ? new Telegraf(token) : null;

// تسجيل الـ webhook مرة واحدة:  GET /api/telegram?setup=1
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("setup") && bot) {
    const url = `${process.env.TELEGRAM_WEBHOOK_URL}?token=${token}`;
    await bot.telegram.setWebhook(url);
    return NextResponse.json({ ok: true, webhook: url });
  }
  return NextResponse.json({ ok: false });
}

export async function POST(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get("token");
  if (secret !== token) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const update = await req.json();
  const msg = update?.message;
  if (!msg?.text || !msg?.chat?.id) return NextResponse.json({ ok: true });
  try {
    const reply = await handleMessage("telegram", String(msg.chat.id), msg.text);
    await bot!.telegram.sendMessage(msg.chat.id, reply);
  } catch (e) {
    console.error("telegram error", e);
  }
  return NextResponse.json({ ok: true });
}
