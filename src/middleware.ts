import { NextRequest, NextResponse } from "next/server";

// حماية الداش بورد بكلمة سر أدمن (Basic Auth) — الصفحات العامة والشات مفتوحة
export function middleware(req: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return NextResponse.next(); // تطوير محلي بدون كلمة سر
  const auth = req.headers.get("authorization") ?? "";
  const [scheme, encoded] = auth.split(" ");
  if (scheme === "Basic" && encoded) {
    const decoded = atob(encoded);
    const pass = decoded.slice(decoded.indexOf(":") + 1);
    if (pass === password) return NextResponse.next();
  }
  return new NextResponse("مطلوب تسجيل دخول الأدمن", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Clinic Dashboard", charset="UTF-8"' },
  });
}

export const config = { matcher: ["/dashboard/:path*"] };
