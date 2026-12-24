import { NextRequest, NextResponse } from "next/server";
import { handleAIMessage } from "@/lib/ai-agent";
const buckets = new Map<string, { count: number; resetAt: number }>();
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const now = Date.now(); const bucket = buckets.get(ip);
  if (bucket && bucket.resetAt > now && bucket.count >= 25) return NextResponse.json({ error: "rate limited" }, { status: 429 });
  if (!bucket || bucket.resetAt <= now) buckets.set(ip, { count: 1, resetAt: now + 60_000 }); else bucket.count++;
  try {
    const body = await req.json(); const message = typeof body?.message === "string" ? body.message.trim() : "";
    const userId = typeof body?.userId === "string" ? body.userId.slice(0, 100) : "web-guest";
    if (!message || message.length > 1000) return NextResponse.json({ error: "message must be 1-1000 characters" }, { status: 400 });
    const reply = await handleAIMessage("chatbot", userId, message);
    return NextResponse.json({ reply });
  } catch { return NextResponse.json({ error: "invalid request" }, { status: 400 }); }
}
