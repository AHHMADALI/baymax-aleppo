import { NextRequest, NextResponse } from "next/server";
import { handleMessage } from "@/lib/booking";

// الشات بوت داخل الموقع — يعمل بنفس محرك الحجز الموحّد
export async function POST(req: NextRequest) {
  const { userId = "web-guest", message } = await req.json();
  if (!message) return NextResponse.json({ error: "message required" }, { status: 400 });
  const reply = await handleMessage("chatbot", userId, message);
  return NextResponse.json({ reply });
}
