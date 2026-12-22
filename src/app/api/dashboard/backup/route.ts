import { NextRequest, NextResponse } from "next/server";
import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors, services, doctorServices, patients, slots, appointments, clinicSettings, waitlist, notifications } from "@/lib/schema";
import { timingSafeEqualStr } from "@/lib/validate";

/* نسخة احتياطية JSON كاملة — للأدمن فقط */
export async function GET(req: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return NextResponse.json({ error: "غير مهيّأ" }, { status: 503 });
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  let ok = false;
  if (scheme === "Basic" && encoded) {
    try {
      const decoded = Buffer.from(encoded, "base64").toString("utf8");
      const idx = decoded.indexOf(":");
      ok = idx >= 0 && timingSafeEqualStr(decoded.slice(idx + 1), password);
    } catch { ok = false; }
  }
  if (!ok)
    return new NextResponse("مطلوب تسجيل دخول الأدمن", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Clinic Dashboard", charset="UTF-8"' },
    });
  await ensureDb();
  const [d, s, ds, p, sl, a, cfg, w, n] = await Promise.all([
    db.select().from(doctors), db.select().from(services), db.select().from(doctorServices),
    db.select().from(patients), db.select().from(slots), db.select().from(appointments),
    db.select().from(clinicSettings), db.select().from(waitlist), db.select().from(notifications),
  ]);
  const body = JSON.stringify({
    exportedAt: new Date().toISOString(),
    doctors: d, services: s, doctorServices: ds, patients: p, slots: sl,
    appointments: a.map(({ cancelTokenHash, ...rest }) => rest),
    clinicSettings: cfg, waitlist: w, notifications: n,
  }, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="clinic-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
