import { NextRequest, NextResponse } from "next/server";
import { handleMessage } from "@/lib/booking";
import { timingSafeEqualStr } from "@/lib/validate";
import { createHash } from "crypto";
import { Telegraf } from "telegraf";

const token = process.env.TELEGRAM_BOT_TOKEN;
const bot = token ? new Telegraf(token) : null;
/* سرّ الويبهوك مشتق من التوكن ويصل بترويسة، لا يظهر بالرابط أبداً */
const webhookSecret = token ? createHash("sha256").update(token).digest("hex") : "";

function isAdmin(req: NextRequest): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  if (scheme !== "Basic" || !encoded) return false;
  try {
    const decoded = Buffer.from(encoded, "base64").toString("utf8");
    const idx = decoded.indexOf(":");
    return idx >= 0 && timingSafeEqualStr(decoded.slice(idx + 1), password);
  } catch { return false; }
}

/* تسجيل الـ webhook: للأدمن فقط، ولا يُرجع التوكن */
export async function GET(req: NextRequest) {
  if (!bot) return NextResponse.json({ ok: false, error: "البوت غير مهيّأ." }, { status: 503 });
  if (!isAdmin(req))
    return NextResponse.json({ ok: false, error: "غير مصرّح." }, { status: 401 });
  if (!req.nextUrl.searchParams.get("setup"))
    return NextResponse.json({ ok: true, configured: true });
  const url = process.env.TELEGRAM_WEBHOOK_URL ?? "";
  if (!url.startsWith("https://"))
    return NextResponse.json({ ok: false, error: "TELEGRAM_WEBHOOK_URL يجب أن يكون HTTPS." }, { status: 500 });
  try {
    await bot.telegram.setWebhook(url, { secret_token: webhookSecret });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("telegram setup error", e);
    return NextResponse.json({ ok: false, error: "فشل تسجيل الويبهوك." }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  if (!bot) return NextResponse.json({ error: "غير مهيّأ" }, { status: 503 });
  const secret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!timingSafeEqualStr(secret, webhookSecret))
    return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });
  let update: any;
  try { update = await req.json(); }
  catch { return NextResponse.json({ ok: true }); }
  const msg = update?.message;
  if (typeof msg?.text !== "string" || msg.text.length > 1000 || !Number.isSafeInteger(msg?.chat?.id))
    return NextResponse.json({ ok: true });
  try {
    const reply = await handleMessage("telegram", String(msg.chat.id), msg.text);
    await bot.telegram.sendMessage(msg.chat.id, reply);
  } catch (e) {
    console.error("telegram error", e);
  }
  return NextResponse.json({ ok: true });
}
