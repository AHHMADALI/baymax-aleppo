"use server";
import { hash } from "bcryptjs";
import { db } from "@/lib/db";
import { requireUser, audit } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
export async function createStaff(formData: FormData) {
  await requireUser(["owner"]);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  const role = String(formData.get("role") || "receptionist");
  if (!name || name.length > 80 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12 || !["admin", "receptionist"].includes(role)) throw new Error("Invalid staff details");
  await db.user.create({ data: { name, email, passwordHash: await hash(password, 12), role } });
  await audit("create", "user");
  revalidatePath("/dashboard/team");
}
export async function setStaffActive(id: number, active: boolean) {
  await requireUser(["owner"]);
  if (!Number.isInteger(id) || id < 1) throw new Error("Invalid user");
  const updated = await db.user.updateMany({ where: { id, role: { not: "owner" } }, data: { active } });
  if (updated.count !== 1) throw new Error("Owner account cannot be disabled here");
  await audit(active ? "activate" : "deactivate", "user", id);
  revalidatePath("/dashboard/team");
}
