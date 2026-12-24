"use server";
import { db } from "@/lib/db";
import { requireUser, audit } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
const teeth = new Set([11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48,51,52,53,54,55,61,62,63,64,65,71,72,73,74,75,81,82,83,84,85]);
const surfaces = new Set(["all","O","M","D","B","L"]);
export async function addTreatmentItem(formData: FormData) {
  const user = await requireUser(["owner", "admin", "doctor"]);
  const patientId = Number(formData.get("patientId"));
  const toothNumber = Number(formData.get("toothNumber"));
  const doctorRaw = String(formData.get("doctorId") || "");
  const doctorId = doctorRaw ? Number(doctorRaw) : null;
  const procedureName = String(formData.get("procedureName") || "").trim();
  const price = Number(formData.get("price") || 0);
  const sessionsPlanned = Number(formData.get("sessionsPlanned") || 1);
  const surface = String(formData.get("surface") || "all");
  const notes = String(formData.get("notes") || "").trim();
  if (!Number.isInteger(patientId) || patientId < 1 || !teeth.has(toothNumber) || !surfaces.has(surface) || !procedureName || procedureName.length > 120 || !Number.isFinite(price) || price < 0 || price > 100000000 || !Number.isInteger(sessionsPlanned) || sessionsPlanned < 1 || sessionsPlanned > 30 || notes.length > 1000) throw new Error("بيانات الخطة العلاجية غير صالحة");
  const patient = await db.patient.findUnique({ where: { id: patientId }, select: { id: true } });
  if (!patient) throw new Error("المريض غير موجود");
  if (doctorId !== null && (!Number.isInteger(doctorId) || !await db.doctor.findUnique({ where: { id: doctorId }, select: { id: true } }))) throw new Error("الطبيب غير موجود");
  await db.$transaction(async tx => {
    let plan = await tx.treatmentPlan.findFirst({ where: { patientId, status: "active" }, orderBy: { createdAt: "desc" } });
    if (!plan) plan = await tx.treatmentPlan.create({ data: { patientId, title: "الخطة العلاجية", createdBy: user.name } });
    await tx.treatmentPlanItem.create({ data: { planId: plan.id, toothNumber, surfaces: surface, procedureName, price, doctorId, sessionsPlanned, notes: notes || null } });
  });
  await audit("create", "treatment_item", patientId, `tooth=${toothNumber}; procedure=${procedureName}`);
  revalidatePath("/dashboard/treatment-plans");
  revalidatePath("/dashboard/dental-chart");
}
export async function updateTreatmentProgress(formData: FormData) {
  await requireUser(["owner", "admin", "doctor"]);
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") || "");
  const sessionsCompleted = Number(formData.get("sessionsCompleted"));
  if (!Number.isInteger(id) || id < 1 || !["planned", "in_progress", "completed", "cancelled"].includes(status) || !Number.isInteger(sessionsCompleted) || sessionsCompleted < 0 || sessionsCompleted > 30) throw new Error("بيانات التحديث غير صالحة");
  const item = await db.treatmentPlanItem.findUnique({ where: { id: id }, select: { sessionsPlanned: true, plan: { select: { patientId: true } } } });
  if (!item || sessionsCompleted > item.sessionsPlanned || (status === "completed" && sessionsCompleted !== item.sessionsPlanned)) throw new Error("عدد الجلسات المنجزة غير صالح؛ لا يمكن إكمال الإجراء قبل تسجيل كل الجلسات المطلوبة.");
  await db.treatmentPlanItem.update({ where: { id }, data: { status, sessionsCompleted } });
  await audit("update", "treatment_item", id, `status=${status}; sessions=${sessionsCompleted}`);
  revalidatePath("/dashboard/treatment-plans");
}
