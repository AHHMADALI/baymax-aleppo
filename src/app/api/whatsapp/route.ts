import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import { handleMessage } from "@/lib/booking";

// واتساب عبر Twilio WhatsApp API
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const from = String(form.get("From") || "");      // whatsapp:+963...
  const body = String(form.get("Body") || "");
  if (!from || !body) return NextResponse.json({ error: "bad request" }, { status: 400 });

  let reply = "حدث خطأ، حاول لاحقاً.";
  try {
    reply = await handleMessage("whatsapp", from.replace("whatsapp:", ""), body);
  } catch (e) { console.error("whatsapp error", e); }

  const res = new NextResponse(
    `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${reply}</Message></Response>`,
    { headers: { "Content-Type": "text/xml" } }
  );
  return res;
}
