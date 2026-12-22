import Link from "next/link";
import { notFound } from "next/navigation";
import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { patients as patientsT, appointments as appointmentsT, doctors as doctorsT, services as servicesT } from "@/lib/schema";
import { asc, eq } from "drizzle-orm";
import Flash from "@/components/Flash";
import { updatePatient, recordPayment } from "../../actions";
import { formatDamascusDateTime } from "@/lib/time";
import { formatSYP } from "@/lib/validate";
import { markNoShows } from "@/lib/no-show";

export const dynamic = "force-dynamic";

const STATUS_AR: Record<string, string> = {
  confirmed: "مؤكد", done: "حضر/منتهي", cancelled: "ملغي", "no-show": "عدم الحضور",
};
import { visitLabel } from "@/lib/visits";

export default async function PatientPage({
  params, searchParams,
}: {
  params: { id: string };
  searchParams: { error?: string; ok?: string };
}) {
  await ensureDb();
  await markNoShows();
  if (!/^\d{1,10}$/.test(params.id)) notFound();
  const id = Number(params.id);
  const [patient] = await db.select().from(patientsT).where(eq(patientsT.id, id));
  if (!patient) notFound();
  const rows = await db
    .select({ appointment: appointmentsT, doctor: doctorsT, service: servicesT })
    .from(appointmentsT)
    .innerJoin(doctorsT, eq(appointmentsT.doctorId, doctorsT.id))
    .innerJoin(servicesT, eq(appointmentsT.serviceId, servicesT.id))
    .where(eq(appointmentsT.patientId, id))
    .orderBy(asc(appointmentsT.dateTime));
  let visitNo = 0;
  const visits = rows.map((r) => ({
    ...r.appointment, doctor: r.doctor, service: r.service,
    visit: r.appointment.status === "cancelled" ? 0 : ++visitNo,
  }));
  const active = visits.filter((v) => v.status !== "cancelled");
  const total = active.reduce((s, v) => s + v.price, 0);
  const paid = active.reduce((s, v) => s + v.paid, 0);
  const remaining = total - paid;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl md:text-3xl font-bold">{patient.name}</h1>
        <Link href="/dashboard/patients" className="text-teal-700 font-semibold">← كل المرضى</Link>
      </div>
      <Flash error={searchParams.error} ok={searchParams.ok} />

      {patient.allergies && (
        <div className="mb-6 rounded-xl bg-red-600 text-white px-4 py-3 font-bold" role="alert">
          ⚠️ حساسية: {patient.allergies}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3 mb-8">
        {[["الإجمالي", formatSYP(total)], ["المدفوع", formatSYP(paid)], ["المتبقي", formatSYP(remaining)]].map(([l, v]) => (
          <div key={l} className="card !p-4 text-center">
            <div className={`text-lg md:text-2xl font-bold ${l === "المتبقي" && remaining > 0 ? "text-red-600" : "text-teal-700"}`}>{v}</div>
            <div className="text-gray-500 text-sm">{l}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 mb-10">
        <form action={updatePatient.bind(null, patient.id)} className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">ملف المريض الطبي</h2>
          <div><label className="block mb-1 font-semibold">الاسم</label>
            <input name="name" required minLength={2} maxLength={80} defaultValue={patient.name} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف</label>
            <input name="phone" required dir="ltr" defaultValue={patient.phone} className="input"
              pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx" maxLength={13} inputMode="tel" /></div>
          <div><label className="block mb-1 font-semibold">⚠️ الحساسية</label>
            <textarea name="allergies" rows={2} maxLength={500} defaultValue={patient.allergies ?? ""} className="input" placeholder="مثال: بنسلين" /></div>
          <div><label className="block mb-1 font-semibold">الأمراض الموجودة / المزمنة</label>
            <textarea name="chronicDiseases" rows={2} maxLength={500} defaultValue={patient.chronicDiseases ?? ""} className="input" placeholder="مثال: سكري، ضغط" /></div>
          <div><label className="block mb-1 font-semibold">كشف طبي / ملاحظات طبية</label>
            <textarea name="medicalNotes" rows={3} maxLength={500} defaultValue={patient.medicalNotes ?? ""} className="input" /></div>
          <div><label className="block mb-1 font-semibold">ملاحظات عامة</label>
            <textarea name="notes" rows={2} maxLength={500} defaultValue={patient.notes ?? ""} className="input" /></div>
          <button className="btn w-full min-h-[44px]">حفظ الملف</button>
        </form>

        <div className="lg:col-span-2">
          <h2 className="font-bold text-lg mb-4">سجل الزيارات ({visits.length})</h2>
          <div className="card overflow-x-auto !p-0">
            <table className="w-full min-w-[640px] text-right text-sm">
              <thead className="text-gray-500 border-b">
                <tr><th className="p-3">المراجعة</th><th className="p-3">الموعد</th><th className="p-3">الطبيب/الخدمة</th>
                  <th className="p-3">الحالة</th><th className="p-3">السعر</th><th className="p-3">المدفوع</th>
                  <th className="p-3">المتبقي</th><th className="p-3">دفعة</th></tr>
              </thead>
              <tbody>
                {visits.length === 0 && <tr><td colSpan={8} className="p-6 text-center text-gray-400">لا زيارات بعد</td></tr>}
                {visits.map((v) => (
                  <tr key={v.id} className={`border-b last:border-0 ${v.status === "no-show" ? "bg-red-50 text-red-800" : ""}`}>
                    <td className="p-3 font-semibold">{v.visit ? visitLabel(v.visit) : "—"}</td>
                    <td className="p-3">{formatDamascusDateTime(v.dateTime)}</td>
                    <td className="p-3">د. {v.doctor.name}<br /><span className="text-gray-500">{v.service.name}</span></td>
                    <td className="p-3">{STATUS_AR[v.status] ?? v.status}</td>
                    <td className="p-3">{formatSYP(v.price)}</td>
                    <td className="p-3">{formatSYP(v.paid)}</td>
                    <td className={`p-3 font-bold ${v.price - v.paid > 0 && v.status !== "cancelled" ? "text-red-600" : ""}`}>
                      {formatSYP(Math.max(0, v.price - v.paid))}</td>
                    <td className="p-3">
                      {v.status !== "cancelled" && v.price - v.paid > 0 && (
                        <form action={recordPayment.bind(null, v.id)} className="flex gap-1">
                          <input type="hidden" name="mode" value="add" />
                          <input name="amount" type="number" min={0} step={1} required placeholder="ل.س"
                            className="input !w-24 !py-1" inputMode="numeric" />
                          <button className="btn !px-2 !py-1 text-xs">سجّل</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
