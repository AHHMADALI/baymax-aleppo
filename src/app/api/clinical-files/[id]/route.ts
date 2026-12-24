import { NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
export const runtime = "nodejs";
export async function GET(_request: Request, { params }: { params: { id: string } }) {
  try {
    await requireUser(["owner", "admin", "doctor"]);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id < 1) return new NextResponse("Not found", { status: 404 });
    const record = await db.clinicalFile.findUnique({ where: { id } });
    if (!record) return new NextResponse("Not found", { status: 404 });
    const rawDir = process.env.CLINICAL_FILES_DIR || "./private/clinical-files";
    const dir = path.resolve(process.env.NODE_ENV === "production" && !rawDir.startsWith("/tmp") ? "/tmp/clinical-files" : rawDir);
    const filePath = path.join(dir, record.storedName);
    if (path.dirname(filePath) !== dir) return new NextResponse("Not found", { status: 404 });
    const bytes = await readFile(filePath);
    const inline = record.mimeType.startsWith("image/");
    return new NextResponse(bytes, { headers: { "Content-Type": record.mimeType, "Content-Length": String(bytes.byteLength), "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(record.originalName)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) { const code = error instanceof Error ? error.message : ""; return new NextResponse(code === "FORBIDDEN" ? "Forbidden" : code === "UNAUTHORIZED" ? "Unauthorized" : "Server error", { status: code === "FORBIDDEN" ? 403 : code === "UNAUTHORIZED" ? 401 : 500 }); }
}
