import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { patients as patientsT, appointments } from "@/lib/schema";
import { count, desc, eq, like, or, sql } from "drizzle-orm";
import Flash from "@/components/Flash";
import { escapeLike, formatSYP } from "@/lib/validate";
import Link from "next/link";

export const dynamic = "force-dynamic";
import { addPatient, deletePatient } from "../actions";

export default async function PatientsPage({ searchParams }: { searchParams: { q?: string; error?: string; ok?: string } }) {
  await ensureDb();
  const patientRows = await db
    .select({ patient: patientsT, apptCount: count(appointments.id),
      totalPrice: sql<number>`COALESCE(SUM(CASE WHEN ${appointments.status} != 'cancelled' THEN ${appointments.price} ELSE 0 END),0)`,
      totalPaid: sql<number>`COALESCE(SUM(CASE WHEN ${appointments.status} != 'cancelled' THEN ${appointments.paid} ELSE 0 END),0)` })
    .from(patientsT)
    .leftJoin(appointments, eq(appointments.patientId, patientsT.id))
    .where(searchParams.q
      ? or(sql`${patientsT.name} LIKE ${"%" + escapeLike(searchParams.q) + "%"} ESCAPE '\\'`,
           sql`${patientsT.phone} LIKE ${"%" + escapeLike(searchParams.q) + "%"} ESCAPE '\\'`)
      : undefined)
    .limit(500)
    .groupBy(patientsT.id)
    .orderBy(desc(patientsT.id));
  const patients = patientRows.map((r) => ({ ...r.patient, _count: { appointments: r.apptCount }, totalPrice: Number(r.totalPrice), totalPaid: Number(r.totalPaid) }));
  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">المرضى</h1>
      <Flash error={searchParams.error} ok={searchParams.ok} />
      <div className="grid lg:grid-cols-3 gap-6">
        <form action={addPatient} className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">➕ إضافة مريض</h2>
          <div><label className="block mb-1 font-semibold">الاسم الكامل</label>
            <input name="name" required minLength={2} maxLength={80} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف</label>
            <input name="phone" required className="input" dir="ltr" placeholder="09xxxxxxxx" pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx" maxLength={13} inputMode="tel" /></div>
          <div><label className="block mb-1 font-semibold">⚠️ الحساسية</label>
            <textarea name="allergies" className="input" rows={2} maxLength={500} placeholder="مثال: بنسلين" /></div>
          <div><label className="block mb-1 font-semibold">الأمراض الموجودة</label>
            <textarea name="chronicDiseases" className="input" rows={2} maxLength={500} placeholder="مثال: سكري، ضغط" /></div>
          <div><label className="block mb-1 font-semibold">كشف طبي</label>
            <textarea name="medicalNotes" className="input" rows={2} maxLength={500} /></div>
          <div><label className="block mb-1 font-semibold">ملاحظات (اختياري)</label>
            <textarea name="notes" className="input" rows={2} maxLength={500} /></div>
          <button className="btn w-full">حفظ المريض</button>
        </form>
        <div className="lg:col-span-2">
          <form className="mb-4" action="/dashboard/patients">
            <input name="q" defaultValue={searchParams.q?.slice(0, 100)} maxLength={100} className="input" placeholder="🔍 بحث بالاسم أو الهاتف..." />
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px] text-right text-sm">
              <thead className="text-gray-500 border-b">
                <tr><th className="p-3">#</th><th className="p-3">الاسم</th><th className="p-3">الهاتف</th><th className="p-3">الحجوزات</th><th className="p-3">المتبقي</th><th className="p-3"></th></tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3">{p.id}</td>
                    <td className="p-3 font-semibold">
                      <Link href={`/dashboard/patients/${p.id}`} className="text-teal-800 hover:underline">{p.name}</Link>
                      {p.allergies && <span className="block mt-1 bg-red-600 text-white text-xs font-bold rounded-full px-2 py-0.5 w-fit">⚠️ حساسية: {p.allergies}</span>}
                      {p.chronicDiseases && <span className="block text-xs text-gray-500 mt-1">{p.chronicDiseases}</span>}
                    </td>
                    <td className="p-3" dir="ltr">{p.phone}</td>
                    <td className="p-3"><span className="bg-teal-100 text-teal-800 px-2 py-1 rounded-full text-xs">{p._count.appointments}</span></td>
                    <td className={`p-3 font-bold ${p.totalPrice - p.totalPaid > 0 ? "text-red-600" : ""}`}>{formatSYP(Math.max(0, p.totalPrice - p.totalPaid))}</td>
                    <td className="p-3">
                      <form action={deletePatient.bind(null, p.id)}>
                        <button className="text-red-600 hover:underline text-xs">حذف</button>
                      </form>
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
