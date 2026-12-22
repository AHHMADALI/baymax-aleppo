import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { appointments as appointmentsT, doctors as doctorsT, services as servicesT } from "@/lib/schema";
import { and, eq, gte, lte } from "drizzle-orm";
import { markNoShows } from "@/lib/no-show";
import { damascusToday, damascusDayRange, damascusToUtc } from "@/lib/time";
import { formatSYP } from "@/lib/validate";

export const dynamic = "force-dynamic";

function summarize(rows: { status: string; price: number; paid: number }[]) {
  const active = rows.filter((r) => r.status !== "cancelled");
  return {
    total: rows.length,
    attended: rows.filter((r) => r.status === "done").length,
    noShow: rows.filter((r) => r.status === "no-show").length,
    cancelled: rows.filter((r) => r.status === "cancelled").length,
    upcoming: rows.filter((r) => r.status === "confirmed").length,
    collected: active.reduce((s, r) => s + r.paid, 0),
    remaining: active.reduce((s, r) => s + Math.max(0, r.price - r.paid), 0),
    billed: active.reduce((s, r) => s + r.price, 0),
  };
}

export default async function ReportsPage() {
  await ensureDb();
  await markNoShows();
  const today = damascusToday();
  const day = damascusDayRange(today);
  const [y, m] = today.split("-").map(Number);
  const monthStart = damascusToUtc(`${y}-${String(m).padStart(2, "0")}-01`, "00:00");
  const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const monthEnd = new Date(damascusToUtc(nextMonth, "00:00").getTime() - 1000);

  const [dayRows, monthRows, doctors, services] = await Promise.all([
    db.select().from(appointmentsT)
      .where(and(gte(appointmentsT.dateTime, day.start), lte(appointmentsT.dateTime, day.end))),
    db.select().from(appointmentsT)
      .where(and(gte(appointmentsT.dateTime, monthStart), lte(appointmentsT.dateTime, monthEnd))),
    db.select().from(doctorsT),
    db.select().from(servicesT),
  ]);
  const d = summarize(dayRows);
  const mo = summarize(monthRows);

  const byDoctor = doctors.map((doc) => ({
    name: doc.name,
    ...summarize(monthRows.filter((r) => r.doctorId === doc.id)),
  }));
  const byService = services.map((svc) => ({
    name: svc.name,
    ...summarize(monthRows.filter((r) => r.serviceId === svc.id)),
  }));

  const cards = (t: string, s: ReturnType<typeof summarize>) => (
    <section className="mb-10">
      <h2 className="text-xl font-bold mb-4">{t}</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          ["المواعيد", String(s.total)], ["الحضور", String(s.attended)],
          ["عدم الحضور", String(s.noShow)], ["ملغاة", String(s.cancelled)],
          ["قادمة مؤكدة", String(s.upcoming)], ["إجمالي الأسعار", formatSYP(s.billed)],
          ["المحصّل", formatSYP(s.collected)], ["المتبقي", formatSYP(s.remaining)],
        ].map(([label, value]) => (
          <div key={label} className="card !p-4 text-center">
            <div className="text-xl md:text-2xl font-bold text-teal-700">{value}</div>
            <div className="text-gray-500 text-sm">{label}</div>
          </div>
        ))}
      </div>
    </section>
  );

  const table = (t: string, rows: { name: string; total: number; attended: number; noShow: number; collected: number; remaining: number }[]) => (
    <section className="mb-10">
      <h2 className="text-xl font-bold mb-4">{t} — هذا الشهر</h2>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[560px] text-right text-sm">
          <thead className="text-gray-500 border-b">
            <tr><th className="p-3">الاسم</th><th className="p-3">مواعيد</th><th className="p-3">حضور</th>
              <th className="p-3">عدم حضور</th><th className="p-3">المحصّل</th><th className="p-3">المتبقي</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b last:border-0">
                <td className="p-3 font-semibold">{r.name}</td><td className="p-3">{r.total}</td>
                <td className="p-3">{r.attended}</td><td className="p-3 text-red-600">{r.noShow}</td>
                <td className="p-3">{formatSYP(r.collected)}</td><td className="p-3">{formatSYP(r.remaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl md:text-3xl font-bold">التقارير 📊</h1>
        <a href="/api/dashboard/backup" className="btn !bg-gray-700 min-h-[44px] leading-[44px]">⬇️ نسخة احتياطية</a>
      </div>
      {cards(`اليوم (${today})`, d)}
      {cards("هذا الشهر", mo)}
      {table("حسب الطبيب", byDoctor)}
      {table("حسب الخدمة", byService)}
    </div>
  );
}
