import { NextRequest, NextResponse } from "next/server";
import { handleAIMessage } from "@/lib/ai-agent";
import { Telegraf } from "telegraf";
const token = process.env.TELEGRAM_BOT_TOKEN;
const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
const bot = token ? new Telegraf(token) : null;
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("setup") !== "1") return NextResponse.json({ ok: false }, { status: 404 });
  if (!bot || !process.env.TELEGRAM_WEBHOOK_URL || !webhookSecret || webhookSecret.length < 16) return NextResponse.json({ error: "Telegram webhook configuration is incomplete" }, { status: 503 });
  await bot.telegram.setWebhook(process.env.TELEGRAM_WEBHOOK_URL, { secret_token: webhookSecret });
  return NextResponse.json({ ok: true, message: "Webhook configured" });
}
export async function POST(req: NextRequest) {
  if (!bot || !webhookSecret || req.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const update = await req.json(); const msg = update?.message;
  if (!msg?.text || !msg?.chat?.id) return NextResponse.json({ ok: true });
  try { const reply = await handleAIMessage("telegram", String(msg.chat.id), String(msg.text).slice(0, 1000)); await bot.telegram.sendMessage(msg.chat.id, reply); }
  catch (e) { console.error("telegram error", e); }
  return NextResponse.json({ ok: true });
}
