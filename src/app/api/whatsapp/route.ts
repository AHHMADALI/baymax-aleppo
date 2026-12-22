import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import { handleMessage } from "@/lib/booking";

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

/* واتساب عبر Twilio — لا نقبل إلا طلبات موقّعة من Twilio فعلاً */
export async function POST(req: NextRequest) {
  const authToken = process.env.WHATSAPP_AUTH_TOKEN;
  if (!authToken || authToken === "twilio-auth-token")
    return NextResponse.json({ error: "غير مهيّأ" }, { status: 503 });

  let form: FormData;
  try { form = await req.formData(); }
  catch { return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 }); }

  const params: Record<string, string> = {};
  form.forEach((v, k) => { if (typeof v === "string") params[k] = v; });

  const signature = req.headers.get("x-twilio-signature") ?? "";
  const url = process.env.WHATSAPP_WEBHOOK_URL
    || `${req.headers.get("x-forwarded-proto") ?? "https"}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? ""}${req.nextUrl.pathname}`;
  if (!signature || !twilio.validateRequest(authToken, signature, url, params))
    return NextResponse.json({ error: "غير مصرّح" }, { status: 401 });

  const from = params.From ?? "";
  const body = params.Body ?? "";
  if (!/^whatsapp:\+\d{7,15}$/.test(from) || !body || body.length > 1000)
    return NextResponse.json({ error: "طلب غير صالح" }, { status: 400 });

  let reply = "حدث خطأ، حاول لاحقاً.";
  try {
    reply = await handleMessage("whatsapp", from.replace("whatsapp:", ""), body);
  } catch (e) { console.error("whatsapp error", e); }

  return new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(reply)}</Message></Response>`,
    { headers: { "Content-Type": "text/xml; charset=utf-8" } }
  );
}
