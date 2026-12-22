import { NextRequest, NextResponse } from "next/server";
import { handleMessage } from "@/lib/booking";

/* الشات بوت داخل الموقع — تحقق صارم من المدخلات */
export async function POST(req: NextRequest) {
  let body: unknown;
  try { body = await req.json(); }
  catch { return NextResponse.json({ error: "طلب غير صالح." }, { status: 400 }); }
  const { userId, message } = (body ?? {}) as Record<string, unknown>;
  if (typeof message !== "string" || !message.trim() || message.length > 500)
    return NextResponse.json({ error: "الرسالة مطلوبة وبحد أقصى 500 حرف." }, { status: 400 });
  const uid = typeof userId === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(userId) ? userId : "web-guest";
  try {
    const reply = await handleMessage("chatbot", uid, message);
    return NextResponse.json({ reply });
  } catch (e) {
    console.error("chat error", e);
    return NextResponse.json({ error: "حدث خطأ، حاول لاحقاً." }, { status: 500 });
  }
}
