import { NextRequest, NextResponse } from "next/server";
import twilio from "twilio";
import { handleAIMessage } from "@/lib/ai-agent";
export async function POST(req: NextRequest) {
  const authToken = process.env.WHATSAPP_AUTH_TOKEN;
  const expectedUrl = process.env.WHATSAPP_WEBHOOK_URL;
  if (!authToken || !expectedUrl) return NextResponse.json({ error: "WhatsApp webhook is not configured" }, { status: 503 });
  const form = await req.formData();
  const params: Record<string, string> = {};
  form.forEach((value, key) => { params[key] = String(value); });
  const signature = req.headers.get("x-twilio-signature") || "";
  if (!twilio.validateRequest(authToken, signature, expectedUrl, params)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const from = String(form.get("From") || ""); const body = String(form.get("Body") || "").slice(0, 1000);
  if (!from || !body) return NextResponse.json({ error: "bad request" }, { status: 400 });
  let reply = "حدث خطأ، حاول لاحقاً.";
  try { reply = await handleAIMessage("whatsapp", from.replace("whatsapp:", ""), body); }
  catch (e) { console.error("whatsapp error", e); }
  const escapeXml = (value: string) => value.replace(/[<>&'\"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" }[c]!));
  return new NextResponse(`<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(reply)}</Message></Response>`, { headers: { "Content-Type": "text/xml; charset=utf-8" } });
}
