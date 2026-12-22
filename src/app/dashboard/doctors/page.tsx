import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, slots, doctorServices } from "@/lib/schema";
import { count, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
import { addDoctor, deleteDoctor } from "../actions";
import Flash from "@/components/Flash";

export default async function DoctorsPage({ searchParams }: { searchParams: { error?: string; ok?: string } }) {
  await ensureDb();
  const [services, doctorRows] = await Promise.all([
    db.select().from(servicesT),
    db.select({ doctor: doctorsT, slotCount: count(slots.id) })
      .from(doctorsT)
      .leftJoin(slots, eq(slots.doctorId, doctorsT.id))
      .groupBy(doctorsT.id),
  ]);
  const doctors = [];
  for (const r of doctorRows) {
    const svc = await db.select({ service: servicesT }).from(servicesT)
      .innerJoin(doctorServices, eq(doctorServices.serviceId, servicesT.id))
      .where(eq(doctorServices.doctorId, r.doctor.id));
    doctors.push({ ...r.doctor, services: svc.map((x) => x.service), _count: { slots: r.slotCount } });
  }
  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">الأطباء</h1>
      <Flash error={searchParams.error} ok={searchParams.ok} />
      <div className="grid lg:grid-cols-3 gap-6">
        <form action={addDoctor} className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">➕ إضافة طبيب</h2>
          <div><label className="block mb-1 font-semibold">اسم الطبيب</label>
            <input name="name" required minLength={2} maxLength={80} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الاختصاص</label>
            <input name="specialty" required minLength={2} maxLength={60} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف (اختياري)</label>
            <input name="phone" className="input" dir="ltr" placeholder="09xxxxxxxx" pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx" maxLength={13} inputMode="tel" /></div>
          <div>
            <label className="block mb-1 font-semibold">الخدمات التي يقدمها</label>
            <div className="grid grid-cols-2 gap-2">
              {services.map((s) => (
                <label key={s.id} className="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2 cursor-pointer">
                  <input type="checkbox" name="services" value={s.id} /> {s.name}
                </label>
              ))}
            </div>
          </div>
          <button className="btn w-full">حفظ الطبيب</button>
        </form>
        <div className="lg:col-span-2 space-y-4">
          {doctors.map((d) => (
            <div key={d.id} className="card flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-teal-100 flex items-center justify-center text-2xl">👨‍⚕️</div>
                <div>
                  <h3 className="font-bold text-lg">د. {d.name}</h3>
                  <p className="text-gray-500 text-sm">{d.specialty} — {d._count.slots} وقت متاح</p>
                  <div className="flex gap-1 mt-1 flex-wrap">
                    {d.services.map((s) => <span key={s.id} className="bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full text-xs">{s.name}</span>)}
                  </div>
                </div>
              </div>
              <form action={deleteDoctor.bind(null, d.id)}>
                <button className="text-red-600 hover:underline text-xs">حذف</button>
              </form>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
