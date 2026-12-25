import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { db } from "@/lib/db";

const COOKIE = "clinic_session";
const SESSION_SECONDS = 60 * 60 * 8;
function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters.");
  return new TextEncoder().encode(value);
}
export type SessionUser = { id: number; name: string; email: string; role: string; sessionVersion: number };
export async function createSession(user: SessionUser) {
  const token = await new SignJWT({ id: user.id, name: user.name, email: user.email, role: user.role, sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt().setExpirationTime(`${SESSION_SECONDS}s`).sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
}
export async function destroySession() { (await cookies()).delete(COOKIE); }
export async function revokeUserSessions(userId: number) {
  await db.user.update({ where: { id: userId }, data: { sessionVersion: { increment: 1 } } });
}
export async function getSession(): Promise<SessionUser | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (typeof payload.id !== "number" || typeof payload.sv !== "number") return null;
    const user = await db.user.findUnique({ where: { id: payload.id }, select: { id: true, name: true, email: true, role: true, active: true, sessionVersion: true } });
    if (!user?.active || user.sessionVersion !== payload.sv) return null;
    return { id: user.id, name: user.name, email: user.email, role: user.role, sessionVersion: user.sessionVersion };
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
  await db.auditLog.create({ data: { userId: user?.id, action, entity, entityId: entityId == null ? null : String(entityId), details: details?.slice(0, 1000) } });
}
