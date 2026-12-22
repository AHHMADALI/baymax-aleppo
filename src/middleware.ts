import { NextRequest, NextResponse } from "next/server";

/* حماية شاملة: مصادقة الداش بورد + حدّ معدّل + CSRF + حدّ حجم + ترويسات أمنية */

/* حدّ معدّل بالذاكرة (لكل نسخة سيرفر) — كافٍ كخط دفاع أول */
const buckets = new Map<string, { count: number; resetAt: number }>();
function rateLimited(key: string, limit: number, windowMs: number): number {
  const now = Date.now();
  if (buckets.size > 10000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return 0;
  }
  b.count++;
  return b.count > limit ? Math.ceil((b.resetAt - now) / 1000) : 0;
}

function clientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd ? fwd.split(",")[0].trim() : "") || req.headers.get("x-real-ip") || "unknown";
}

async function sha256(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function timingSafeEqual(a: string, b: string): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; "),
};

function withHeaders(res: NextResponse, req: NextRequest): NextResponse {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  if (req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https")
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  return res;
}

const BODY_LIMITS: [string, number][] = [
  ["/api/chat", 16 * 1024],
  ["/api/whatsapp", 64 * 1024],
  ["/api/telegram", 256 * 1024],
  ["/dashboard", 256 * 1024],
];
const RATE_LIMITS: [string, number, number][] = [
  ["/api/chat", 30, 60_000],
  ["/api/whatsapp", 60, 60_000],
  ["/api/telegram", 120, 60_000],
  ["/book", 30, 60_000],
  ["/cancel", 30, 60_000],
];

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const ip = clientIp(req);

  /* حدّ حجم الطلب */
  if (req.method === "POST" || req.method === "PUT") {
    const len = Number(req.headers.get("content-length") || 0);
    const limit = BODY_LIMITS.find(([p]) => path.startsWith(p))?.[1] ?? 256 * 1024;
    if (len > limit)
      return withHeaders(NextResponse.json({ error: "الطلب كبير جداً." }, { status: 413 }), req);
  }

  /* حدّ معدّل للواجهات العامة */
  for (const [prefix, limit, windowMs] of RATE_LIMITS) {
    if (path.startsWith(prefix)) {
      const retry = rateLimited(`${prefix}:${ip}`, limit, windowMs);
      if (retry)
        return withHeaders(
          NextResponse.json({ error: "طلبات كثيرة، انتظر قليلاً." },
            { status: 429, headers: { "Retry-After": String(retry) } }), req);
    }
  }

  /* حماية CSRF: أي POST من موقع آخر يُرفض */
  if (req.method === "POST") {
    const origin = req.headers.get("origin");
    if (origin) {
      let originHost = "";
      try { originHost = new URL(origin).host; } catch { /* origin مشوّه */ }
      const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "";
      if (!originHost || originHost !== host)
        return withHeaders(new NextResponse("طلب مرفوض", { status: 403 }), req);
    }
    if (req.headers.get("sec-fetch-site") === "cross-site")
      return withHeaders(new NextResponse("طلب مرفوض", { status: 403 }), req);
  }

  /* مصادقة الداش بورد — إغلاق كامل عند غياب كلمة السر في الإنتاج */
  if (path === "/dashboard" || path.startsWith("/dashboard/")) {
    const password = process.env.ADMIN_PASSWORD;
    if (!password) {
      if (process.env.NODE_ENV === "production")
        return withHeaders(new NextResponse("الداش بورد غير مهيّأ (ADMIN_PASSWORD مفقودة)", { status: 503 }), req);
      return withHeaders(NextResponse.next(), req);
    }
    const auth = req.headers.get("authorization") ?? "";
    const [scheme, encoded] = auth.split(" ");
    let ok = false;
    if (scheme === "Basic" && encoded && encoded.length <= 1024) {
      try {
        const decoded = atob(encoded);
        const idx = decoded.indexOf(":");
        if (idx >= 0) ok = await timingSafeEqual(decoded.slice(idx + 1), password);
      } catch { ok = false; }
    }
    if (!ok) {
      /* حدّ محاولات الدخول الفاشلة ضد التخمين */
      const retry = rateLimited(`login-fail:${ip}`, 10, 10 * 60_000);
      if (retry)
        return withHeaders(new NextResponse("محاولات كثيرة، انتظر ثم حاول مجدداً.",
          { status: 429, headers: { "Retry-After": String(retry) } }), req);
      return withHeaders(new NextResponse("مطلوب تسجيل دخول الأدمن", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="Clinic Dashboard", charset="UTF-8"' },
      }), req);
    }
  }

  return withHeaders(NextResponse.next(), req);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
