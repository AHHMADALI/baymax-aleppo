import { db } from "@/lib/db";
import DentalChart from "@/components/DentalChart";
import { addDentalFinding } from "./actions";
import { getSession } from "@/lib/auth/session";
export default async function DentalChartPage({ searchParams }: { searchParams: { patientId?: string } }) {
  const user = await getSession();
  const canEdit = !!user && ["owner", "admin", "doctor"].includes(user.role);
  const patients = await db.patient.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, phone: true } });
  const selectedId = Number(searchParams.patientId) || patients[0]?.id || 0;
  const selectedPatient = patients.find((p) => p.id === selectedId);
  const findings = selectedPatient ? await db.dentalFinding.findMany({ where: { patientId: selectedId }, orderBy: { createdAt: "desc" } }) : [];
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-sm text-teal-700 font-bold mb-2">السجل السريري</p><h1 className="text-3xl font-black">مخطط الأسنان الإلكتروني</h1><p className="text-gray-500 mt-2">حدد السن والسطح المطلوب وسجّل الحالة. يمكنك فتح الخطة العلاجية والأشعة من ملف المريض.</p></div>
      <form action="/dashboard/dental-chart" method="get" className="min-w-64"><label className="block text-sm font-bold mb-2">اختيار المريض</label><select name="patientId" defaultValue={selectedId || ""} className="input">{patients.map(p => <option key={p.id} value={p.id}>{p.name} — {p.phone}</option>)}</select><button className="btn mt-2 w-full">فتح ملف المريض</button></form>
    </div>
    {selectedPatient && <div className="flex flex-wrap gap-3 text-sm"><a className="btn" href={`/dashboard/treatment-plans?patientId=${selectedPatient.id}`}>الخطة العلاجية</a><a className="btn" href={`/dashboard/imaging?patientId=${selectedPatient.id}`}>الأشعة والصور الطبية</a></div>}
    {!selectedPatient ? <div className="card text-center py-12"><h2 className="font-bold text-xl">لا يوجد مرضى بعد</h2><p className="text-gray-500 mt-2">أضف مريضاً أولاً من صفحة المرضى حتى تتمكن من إنشاء مخطط أسنان له.</p></div> : <DentalChart patient={selectedPatient} findings={findings.map(f => ({ ...f, createdAt: f.createdAt.toISOString() }))} addAction={addDentalFinding} canEdit={canEdit} />}
  </div>;
}
