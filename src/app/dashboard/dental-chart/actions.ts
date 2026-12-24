"use server";
import { db } from "@/lib/db";
import { requireUser, audit } from "@/lib/auth/session";
import { revalidatePath } from "next/cache";
const allowedTeeth = new Set([11,12,13,14,15,16,17,18,21,22,23,24,25,26,27,28,31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,48,51,52,53,54,55,61,62,63,64,65,71,72,73,74,75,81,82,83,84,85]);
const allowedConditions = new Set(["healthy","caries","filling","crown","root_canal","missing","implant","extraction_needed","bridge","veneer","fracture","other"]);
const allowedSurfaces = new Set(["all","O","M","D","B","L"]);
export async function addDentalFinding(formData: FormData) {
  const user = await requireUser(["owner", "admin", "doctor"]);
  const patientId = Number(formData.get("patientId")); const toothNumber = Number(formData.get("toothNumber"));
  const condition = String(formData.get("condition") || ""); const surface = String(formData.get("surface") || "all");
  const status = String(formData.get("status") || "observed"); const notes = String(formData.get("notes") || "").trim();
  if (!Number.isInteger(patientId) || patientId < 1 || !allowedTeeth.has(toothNumber) || !allowedConditions.has(condition) || !allowedSurfaces.has(surface) || !["observed","planned","completed"].includes(status) || notes.length > 1000) throw new Error("بيانات مخطط الأسنان غير صالحة");
  const patient = await db.patient.findUnique({ where: { id: patientId }, select: { id: true } }); if (!patient) throw new Error("المريض غير موجود");
  await db.dentalFinding.create({ data: { patientId, toothNumber, condition, surface, status, notes: notes || null, recordedBy: user.name } });
  await audit("create", "dental_finding", patientId, `tooth=${toothNumber}; condition=${condition}`);
  revalidatePath("/dashboard/dental-chart");
}
