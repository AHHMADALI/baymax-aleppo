import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, patients as patientsT, appointments as appointmentsT } from "@/lib/schema";
import { and, count, desc, eq, like, or } from "drizzle-orm";
import { bookManual, setAppointmentStatus } from "../actions";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const CHANNEL_AR: Record<string, string> = { chatbot: "شات بوت", telegram: "تلغرام", whatsapp: "واتساب", dashboard: "يدوي" };

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: { q?: string; status?: string; doctor?: string; page?: string };
}) {
  await ensureDb();
  const page = Math.max(1, Number(searchParams.page || 1));
  const conditions = [
    ...(searchParams.status ? [eq(appointmentsT.status, searchParams.status)] : []),
    ...(searchParams.doctor ? [eq(appointmentsT.doctorId, Number(searchParams.doctor))] : []),
    ...(searchParams.q
      ? [or(like(patientsT.name, `%${searchParams.q}%`), like(patientsT.phone, `%${searchParams.q}%`))!]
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
  const appointments = apptRows.map((r) => ({ ...r.appointment, patient: r.patient, doctor: r.doctor, service: r.service }));
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const sp = (p: number) => {
    const params = new URLSearchParams({ ...searchParams, page: String(p) } as any);
    return `/dashboard/appointments?${params}`;
  };
  // تصدير CSV لكل النتائج المفلترة
  const allForCsv = (await joined()).map((r) => ({ ...r.appointment, patient: r.patient, doctor: r.doctor, service: r.service }));
  const csv = ["ID,Patient,Phone,Doctor,Service,DateTime,Status,Channel",
    ...allForCsv.map((a) => [a.id, a.patient.name, a.patient.phone, a.doctor.name, a.service.name,
      a.dateTime.toISOString(), a.status, a.channel].join(","))].join("\n");

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">المواعيد ({total})</h1>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`} download="appointments.csv"
          className="btn !bg-gray-700">⬇️ تصدير CSV</a>
      </div>

      {/* فلاتر */}
      <form className="card mb-6 grid md:grid-cols-4 gap-3 items-end" action="/dashboard/appointments">
        <div><label className="block text-sm mb-1">بحث (اسم/هاتف)</label>
          <input name="q" defaultValue={searchParams.q} className="input" placeholder="ابحث..." /></div>
        <div><label className="block text-sm mb-1">الحالة</label>
          <select name="status" defaultValue={searchParams.status} className="input">
            <option value="">الكل</option><option value="confirmed">مؤكد</option>
            <option value="done">منتهي</option><option value="cancelled">ملغي</option>
          </select></div>
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctor" defaultValue={searchParams.doctor} className="input">
            <option value="">الكل</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}
          </select></div>
        <button className="btn">🔍 فلترة</button>
      </form>

      {/* حجز يدوي */}
      <form action={bookManual} className="card mb-10 grid md:grid-cols-6 gap-3 items-end">
        <div><label className="block text-sm mb-1">المريض</label>
          <input name="patientName" required className="input" placeholder="الاسم" /></div>
        <div><label className="block text-sm mb-1">الهاتف</label>
          <input name="phone" required className="input" dir="ltr" placeholder="+963..." /></div>
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctorId" className="input">{doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}</select></div>
        <div><label className="block text-sm mb-1">الخدمة</label>
          <select name="serviceId" className="input">{services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <div><label className="block text-sm mb-1">التاريخ</label>
          <input name="date" type="date" required className="input" /></div>
        <div><label className="block text-sm mb-1">الوقت</label>
          <input name="time" type="time" required className="input" /></div>
        <button className="btn md:col-span-6">حجز يدوي ✚</button>
      </form>

      {/* الجدول */}
      <div className="card overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead className="text-gray-500 border-b">
            <tr><th className="p-3">#</th><th className="p-3">المريض</th><th className="p-3">الهاتف</th><th className="p-3">الطبيب</th>
              <th className="p-3">الخدمة</th><th className="p-3">الموعد</th><th className="p-3">الحالة</th><th className="p-3">القناة</th><th className="p-3">إجراءات</th></tr>
          </thead>
          <tbody>
            {appointments.map((a) => (
              <tr key={a.id} className="border-b last:border-0">
                <td className="p-3">{a.id}</td>
                <td className="p-3">{a.patient.name}</td>
                <td className="p-3" dir="ltr">{a.patient.phone}</td>
                <td className="p-3">د. {a.doctor.name}</td>
                <td className="p-3">{a.service.name}</td>
                <td className="p-3">{a.dateTime.toLocaleString("ar")}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${
                    a.status === "confirmed" ? "bg-green-100 text-green-800" :
                    a.status === "done" ? "bg-blue-100 text-blue-800" : "bg-red-100 text-red-700"}`}>
                    {{ confirmed: "مؤكد", done: "منتهي", cancelled: "ملغي" }[a.status as string] ?? a.status}
                  </span>
                </td>
                <td className="p-3">{CHANNEL_AR[a.channel] ?? a.channel}</td>
                <td className="p-3">
                  {a.status === "confirmed" && (
                    <div className="flex gap-2">
                      <form action={setAppointmentStatus.bind(null, a.id, "done")}>
                        <button className="text-blue-600 hover:underline text-xs">✔ تم</button>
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
