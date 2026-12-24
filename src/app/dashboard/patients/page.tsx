import { db } from "@/lib/db";
import { addPatient, deletePatient } from "../actions";

export default async function PatientsPage({ searchParams }: { searchParams: { q?: string } }) {
  const patients = await db.patient.findMany({
    where: searchParams.q ? { OR: [{ name: { contains: searchParams.q } }, { phone: { contains: searchParams.q } }] } : {},
    orderBy: { id: "desc" },
    include: { _count: { select: { appointments: true } } },
  });
  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">المرضى</h1>
      <div className="grid lg:grid-cols-3 gap-6">
        <form action={addPatient} className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">➕ إضافة مريض</h2>
          <div><label className="block mb-1 font-semibold">الاسم الكامل</label>
            <input name="name" required className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف</label>
            <input name="phone" required className="input" dir="ltr" placeholder="+963..." /></div>
          <div><label className="block mb-1 font-semibold">ملاحظات (اختياري)</label>
            <textarea name="notes" className="input" rows={3} /></div>
          <button className="btn w-full">حفظ المريض</button>
        </form>
        <div className="lg:col-span-2">
          <form className="mb-4" action="/dashboard/patients">
            <input name="q" defaultValue={searchParams.q} className="input" placeholder="🔍 بحث بالاسم أو الهاتف..." />
          </form>
          <div className="card overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="text-gray-500 border-b">
                <tr><th className="p-3">#</th><th className="p-3">الاسم</th><th className="p-3">الهاتف</th><th className="p-3">الحجوزات</th><th className="p-3">ملف المريض</th><th className="p-3"></th></tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="p-3">{p.id}</td>
                    <td className="p-3 font-semibold">{p.name}</td>
                    <td className="p-3" dir="ltr">{p.phone}</td>
                    <td className="p-3"><span className="bg-teal-100 text-teal-800 px-2 py-1 rounded-full text-xs">{p._count.appointments}</span></td>
                    <td className="p-3"><div className="flex flex-wrap gap-2 text-xs"><a className="text-teal-700 font-bold hover:underline" href={`/dashboard/dental-chart?patientId=${p.id}`}>الأسنان</a><a className="text-teal-700 font-bold hover:underline" href={`/dashboard/treatment-plans?patientId=${p.id}`}>الخطة العلاجية</a><a className="text-teal-700 font-bold hover:underline" href={`/dashboard/imaging?patientId=${p.id}`}>الأشعة</a></div></td>
                    <td className="p-3"><form action={deletePatient.bind(null, p.id)}><button className="text-red-600 hover:underline text-xs">حذف</button></form></td>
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
