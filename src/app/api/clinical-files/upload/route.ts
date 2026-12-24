import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
export const runtime = "nodejs";
const MAX_BYTES = 15 * 1024 * 1024;
const allowed = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
function validSignature(type: string, b: Uint8Array) {
  if (type === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (type === "image/png") return b.slice(0,8).join(",") === "137,80,78,71,13,10,26,10";
  if (type === "image/webp") return String.fromCharCode(...b.slice(0,4)) === "RIFF" && String.fromCharCode(...b.slice(8,12)) === "WEBP";
  if (type === "application/pdf") return String.fromCharCode(...b.slice(0,5)) === "%PDF-";
  return false;
}
export async function POST(request: Request) {
  try {
    const user = await requireUser(["owner", "admin", "doctor"]);
    const form = await request.formData();
    const patientId = Number(form.get("patientId"));
    const category = String(form.get("category") || "other");
    const file = form.get("file");
    if (!Number.isInteger(patientId) || patientId < 1 || !(file instanceof File) || file.size < 1 || file.size > MAX_BYTES || !allowed.has(file.type) || !["panoramic","xray","intraoral","document","other"].includes(category)) return NextResponse.json({ error: "نوع الملف أو حجمه غير مسموح. الحد الأقصى 15MB." }, { status: 400 });
    const patient = await db.patient.findUnique({ where: { id: patientId }, select: { id: true } });
    if (!patient) return NextResponse.json({ error: "المريض غير موجود" }, { status: 404 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!validSignature(file.type, bytes)) return NextResponse.json({ error: "محتوى الملف لا يطابق نوعه" }, { status: 400 });
    const ext = file.type === "image/jpeg" ? ".jpg" : file.type === "image/png" ? ".png" : file.type === "image/webp" ? ".webp" : ".pdf";
    const storedName = `${randomUUID()}${ext}`;
    const rawDir = process.env.CLINICAL_FILES_DIR || "./private/clinical-files";
    const dir = path.resolve(process.env.NODE_ENV === "production" && !rawDir.startsWith("/tmp") ? "/tmp/clinical-files" : rawDir);
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const fullPath = path.join(dir, storedName);
    await writeFile(fullPath, bytes, { flag: "wx", mode: 0o600 });
    try {
      const record = await db.clinicalFile.create({ data: { patientId, category, originalName: file.name.slice(0,180).replace(/[\\/\r\n]/g,"_"), storedName, mimeType: file.type, sizeBytes: file.size, uploadedBy: user.name } });
      return NextResponse.json({ ok: true, id: record.id });
    } catch (error) { await unlink(fullPath).catch(() => undefined); throw error; }
  } catch (error) {
    const message = error instanceof Error && error.message === "FORBIDDEN" ? "ليس لديك صلاحية" : "تعذر رفع الملف";
    const status = error instanceof Error && error.message === "FORBIDDEN" ? 403 : 401;
    return NextResponse.json({ error: message }, { status });
  }
}
