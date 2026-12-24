import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE = "clinic_session";
function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(value);
}
export type SessionUser = { id: number; name: string; email: string; role: string };
export async function createSession(user: SessionUser) {
  const token = await new SignJWT(user).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("8h").sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 8 });
}
export async function destroySession() { (await cookies()).delete(COOKIE); }
export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.id !== "number" || typeof payload.role !== "string") return null;
    const user = await db.user.findUnique({ where: { id: payload.id }, select: { id: true, name: true, email: true, role: true, active: true } });
    if (!user?.active) return null;
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  } catch { return null; }
}
export async function requireUser(roles?: string[]) {
  const user = await getSession();
  if (!user) throw new Error("UNAUTHORIZED");
  if (roles && !roles.includes(user.role)) throw new Error("FORBIDDEN");
  return user;
}
export async function audit(action: string, entity: string, entityId?: number, details?: string) {
  const user = await getSession();
  await db.auditLog.create({ data: { userId: user?.id, action, entity, entityId: entityId == null ? null : String(entityId), details } });
}
