import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, patients as patientsT, appointments as appointmentsT } from "@/lib/schema";
import { and, count, desc, eq, or, sql } from "drizzle-orm";
import Flash from "@/components/Flash";
import { escapeLike } from "@/lib/validate";
import { markNoShows } from "@/lib/no-show";
import { damascusToday, formatDamascusDateTime } from "@/lib/time";
import { bookManual, setAppointmentStatus, recordPayment } from "../actions";
import { formatSYP } from "@/lib/validate";
import { visitLabel } from "@/lib/visits";
import Link from "next/link";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const CHANNEL_AR: Record<string, string> = { chatbot: "شات بوت", telegram: "تلغرام", whatsapp: "واتساب", dashboard: "يدوي" };

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string; doctor?: string; page?: string; error?: string; ok?: string };
}) {
  await ensureDb();
  await markNoShows();
  const page = /^\d{1,6}$/.test(searchParams.page ?? "") ? Math.min(10000, Math.max(1, Number(searchParams.page))) : 1;
  const status = ["confirmed", "done", "cancelled", "no-show"].includes(searchParams.status ?? "")
    ? searchParams.status! : "";
  const doctorFilter = /^\d{1,10}$/.test(searchParams.doctor ?? "") ? Number(searchParams.doctor) : 0;
  const q = (searchParams.q ?? "").slice(0, 100);
  const conditions = [
    ...(status ? [eq(appointmentsT.status, status)] : []),
    ...(doctorFilter ? [eq(appointmentsT.doctorId, doctorFilter)] : []),
    ...(q
      ? [or(sql`${patientsT.name} LIKE ${"%" + escapeLike(q) + "%"} ESCAPE '\\'`,
            sql`${patientsT.phone} LIKE ${"%" + escapeLike(q) + "%"} ESCAPE '\\'`)!]
      : []),
  ];
  const where = conditions.length ? and(...conditions) : undefined;
  const joined = () => db
    .select({ appointment: appointmentsT, patient: patientsT, doctor: doctorsT, service: servicesT })
    .from(appointmentsT)
    .innerJoin(patientsT, eq(appointmentsT.patientId, patientsT.id))
    .innerJoin(doctorsT, eq(appointmentsT.doctorId, doctorsT.id))
    .innerJoin(servicesT, eq(appointmentsT.serviceId, servicesT.id))
    .where(where);
  const [doctors, services, [{ value: total }], apptRows] = await Promise.all([
    db.select().from(doctorsT), db.select().from(servicesT),
    db.select({ value: count() }).from(appointmentsT)
      .innerJoin(patientsT, eq(appointmentsT.patientId, patientsT.id)).where(where),
    joined().orderBy(desc(appointmentsT.dateTime))
      .limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE),
  ]);
  const allVisits = await db.select({ id: appointmentsT.id, patientId: appointmentsT.patientId, status: appointmentsT.status, dateTime: appointmentsT.dateTime })
    .from(appointmentsT).orderBy(appointmentsT.dateTime);
  const visitOf = new Map<number, number>();
  const counter = new Map<number, number>();
  for (const v of allVisits) {
    if (v.status === "cancelled") { visitOf.set(v.id, 0); continue; }
    const n = (counter.get(v.patientId) ?? 0) + 1;
    counter.set(v.patientId, n);
    visitOf.set(v.id, n);
  }
  const appointments = apptRows.map((r) => ({ ...r.appointment, patient: r.patient, doctor: r.doctor, service: r.service, visit: visitOf.get(r.appointment.id) ?? 0 }));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sp = (p: number) => {
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}), ...(doctorFilter ? { doctor: String(doctorFilter) } : {}), page: String(p) });
    return `/dashboard/appointments?${params}`;
  };
  // تصدير CSV لكل النتائج المفلترة
  const allForCsv = (await joined().limit(5000)).map((r) => ({ ...r.appointment, patient: r.patient, doctor: r.doctor, service: r.service }));
  const csvCell = (v: unknown, safe = false) => {
    let t = String(v ?? "");
    if (!safe && /^[=+\-@\t\r]/.test(t)) t = "'" + t; // ضد حقن صيغ CSV
    return `"${t.replace(/"/g, '""')}"`;
  };
  const csv = ["ID,Patient,Phone,Doctor,Service,DateTime,Status,Channel",
    ...allForCsv.map((a) => [csvCell(a.id, true), csvCell(a.patient.name), csvCell(a.patient.phone, true),
      csvCell(a.doctor.name), csvCell(a.service.name), csvCell(a.dateTime.toISOString(), true),
      csvCell(a.status, true), csvCell(a.channel, true)].join(","))].join("\n");

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">المواعيد ({total})</h1>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download="appointments.csv"
          className="btn !bg-gray-700">⬇️ تصدير CSV</a>
      </div>

      <Flash error={searchParams.error} ok={searchParams.ok} />
      {/* فلاتر */}
      <form className="card mb-6 grid md:grid-cols-4 gap-3 items-end" action="/dashboard/appointments">
        <div><label className="block text-sm mb-1">بحث (اسم/هاتف)</label>
          <input name="q" defaultValue={q} maxLength={100} className="input" placeholder="ابحث..." /></div>
        <div><label className="block text-sm mb-1">الحالة</label>
          <select name="status" defaultValue={status} className="input">
            <option value="">الكل</option><option value="confirmed">مؤكد</option>
            <option value="done">منتهي</option><option value="cancelled">ملغي</option><option value="no-show">عدم الحضور</option>
          </select></div>
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctor" defaultValue={doctorFilter ? String(doctorFilter) : ""} className="input">
            <option value="">الكل</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}
          </select></div>
        <button className="btn">🔍 فلترة</button>
      </form>

      {/* حجز يدوي */}
      <form action={bookManual} className="card mb-10 grid md:grid-cols-6 gap-3 items-end">
        <div><label className="block text-sm mb-1">المريض</label>
          <input name="patientName" required minLength={2} maxLength={80} className="input" placeholder="الاسم" /></div>
        <div><label className="block text-sm mb-1">الهاتف</label>
          <input name="phone" required className="input" dir="ltr" placeholder="09xxxxxxxx" pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx" maxLength={13} inputMode="tel" /></div>
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctorId" className="input">{doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}</select></div>
        <div><label className="block text-sm mb-1">الخدمة</label>
          <select name="serviceId" className="input">{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="block text-sm mb-1">التاريخ</label>
          <input name="date" type="date" required min={damascusToday()} className="input" /></div>
        <div><label className="block text-sm mb-1">الوقت</label>
          <input name="time" type="time" required className="input" /></div>
        <button className="btn md:col-span-6">حجز يدوي ✚</button>
      </form>

      {/* الجدول */}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[900px] text-right text-sm">
          <thead className="text-gray-500 border-b">
            <tr><th className="p-3">#</th><th className="p-3">المريض</th><th className="p-3">الهاتف</th><th className="p-3">الطبيب</th>
              <th className="p-3">الخدمة</th><th className="p-3">الموعد</th><th className="p-3">الحالة</th><th className="p-3">السعر/المدفوع/المتبقي</th><th className="p-3">إجراءات</th></tr>
          </thead>
          <tbody>
            {appointments.map((a) => (
              <tr key={a.id} className={`border-b last:border-0 ${a.status === "no-show" ? "bg-red-50 text-red-800" : ""}`}>
                <td className="p-3">{a.id}</td>
                <td className="p-3">
                      <Link href={`/dashboard/patients/${a.patient.id}`} className="font-semibold text-teal-800 hover:underline">{a.patient.name}</Link>
                      <span className="block text-xs text-gray-500">{a.visit ? visitLabel(a.visit) : ""}</span>
                      {a.patient.allergies && <span className="block mt-1 bg-red-600 text-white text-xs font-bold rounded-full px-2 py-0.5 w-fit">⚠️ حساسية: {a.patient.allergies}</span>}
                      {a.patient.chronicDiseases && <span className="block text-xs text-gray-500">{a.patient.chronicDiseases}</span>}
                    </td>
                <td className="p-3" dir="ltr">{a.patient.phone}</td>
                <td className="p-3">د. {a.doctor.name}</td>
                <td className="p-3">{a.service.name}</td>
                <td className="p-3">{formatDamascusDateTime(a.dateTime)}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${
                    a.status === "confirmed" ? "bg-green-100 text-green-800" :
                    a.status === "done" ? "bg-blue-100 text-blue-800" :
                    a.status === "no-show" ? "bg-red-600 text-white font-bold" : "bg-red-100 text-red-700"}`}>
                    {{ confirmed: "مؤكد", done: "منتهي", cancelled: "ملغي", "no-show": "عدم الحضور" }[a.status as string] ?? a.status}
                  </span>
                </td>
                <td className="p-3 text-xs leading-5">
                      {formatSYP(a.price)} / {formatSYP(a.paid)} /{" "}
                      <span className={`font-bold ${a.price - a.paid > 0 && a.status !== "cancelled" ? "text-red-600" : ""}`}>{formatSYP(Math.max(0, a.price - a.paid))}</span>
                      {a.status !== "cancelled" && a.price - a.paid > 0 && (
                        <form action={recordPayment.bind(null, a.id)} className="flex gap-1 mt-1">
                          <input type="hidden" name="mode" value="add" />
                          <input name="amount" type="number" min={0} step={1} required placeholder="دفعة ل.س" className="input !w-24 !py-1" inputMode="numeric" />
                          <button className="btn !px-2 !py-1 text-xs">سجّل</button>
                        </form>
                      )}
                    </td>
                <td className="p-3">
                  {(a.status === "confirmed" || a.status === "no-show") && (
                    <div className="flex gap-2">
                      <form action={setAppointmentStatus.bind(null, a.id, "done")}>
                        <button className="text-blue-600 hover:underline text-xs">{a.status === "no-show" ? "✔ حضر" : "✔ تم"}</button>
                      </form>
                      <form action={setAppointmentStatus.bind(null, a.id, "cancelled")}>
                        <button className="text-red-600 hover:underline text-xs">إلغاء</button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {/* ترقيم الصفحات */}
        <div className="flex items-center justify-center gap-2 p-4">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <a key={p} href={sp(p)}
              className={`w-9 h-9 flex items-center justify-center rounded-lg text-sm ${p === page ? "bg-teal-700 text-white font-bold" : "bg-gray-100 hover:bg-gray-200"}`}>
              {p}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
