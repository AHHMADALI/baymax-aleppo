"use server";
import { compare } from "bcryptjs";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth/session";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 6;
const BLOCK_MS = 15 * 60 * 1000;
function getClientIp(h: Headers) {
  // Use the first proxy-provided address only when the deployment proxy is configured to overwrite this header.
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (forwarded || h.get("x-real-ip") || "unknown").slice(0, 64);
}
async function registerFailure(key: string) {
  await db.$transaction(async tx => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const now = new Date();
    const row = await tx.loginAttempt.findUnique({ where: { key } });
    if (!row || now.getTime() - row.windowStartedAt.getTime() > WINDOW_MS) {
      await tx.loginAttempt.upsert({ where: { key }, create: { key, attempts: 1, windowStartedAt: now }, update: { attempts: 1, windowStartedAt: now, blockedUntil: null } });
      return;
    }
    const attempts = row.attempts + 1;
    await tx.loginAttempt.update({ where: { key }, data: { attempts, blockedUntil: attempts >= MAX_ATTEMPTS ? new Date(now.getTime() + BLOCK_MS) : row.blockedUntil } });
  });
}
export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") || "").trim().toLowerCase().slice(0, 254);
  const password = String(formData.get("password") || "").slice(0, 200);
  const ip = getClientIp(await headers());
  const keys = [`ip:${ip}`, `email:${email}`];
  const attempts = await db.loginAttempt.findMany({ where: { key: { in: keys } } });
  if (attempts.some(row => row.blockedUntil && row.blockedUntil > new Date())) redirect("/login?error=1");
  const user = await db.user.findUnique({ where: { email } });
  const valid = !!user && user.active && await compare(password, user.passwordHash);
  if (!valid || !user) { await Promise.all(keys.map(registerFailure)); redirect("/login?error=1"); }
  await db.loginAttempt.deleteMany({ where: { key: { in: keys } } });
  await createSession({ id: user.id, name: user.name, email: user.email, role: user.role, sessionVersion: user.sessionVersion });
  redirect("/dashboard");
}
export async function logoutAction() { await destroySession(); redirect("/login"); }
