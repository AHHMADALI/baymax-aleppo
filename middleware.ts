import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
export async function middleware(req: NextRequest) {
  const token = req.cookies.get("clinic_session")?.value;
  if (!token) return NextResponse.redirect(new URL("/login", req.url));
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) return NextResponse.redirect(new URL("/login?error=1", req.url));
  try { await jwtVerify(token, new TextEncoder().encode(secret)); return NextResponse.next(); }
  catch { const response = NextResponse.redirect(new URL("/login", req.url)); response.cookies.delete("clinic_session"); return response; }
}
export const config = { matcher: ["/dashboard/:path*"] };
