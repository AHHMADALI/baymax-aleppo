import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { services as servicesT, appointments, doctorServices } from "@/lib/schema";
import { count, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
import { addService, deleteService } from "../actions";
import Flash from "@/components/Flash";
import { formatSYP } from "@/lib/validate";

export default async function ServicesPage({ searchParams }: { searchParams: { error?: string; ok?: string } }) {
  await ensureDb();
  const serviceRows = await db.select().from(servicesT);
  const services = [];
  for (const service of serviceRows) {
    const [[{ value: doctorCount }], [{ value: apptCount }]] = await Promise.all([
      db.select({ value: count() }).from(doctorServices).where(eq(doctorServices.serviceId, service.id)),
      db.select({ value: count() }).from(appointments).where(eq(appointments.serviceId, service.id)),
    ]);
    services.push({ ...service, _count: { doctors: doctorCount, appointments: apptCount } });
  }
  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">الخدمات</h1>
      <Flash error={searchParams.error} ok={searchParams.ok} />
      <div className="grid lg:grid-cols-3 gap-6">
        <form action={addService} className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">➕ إضافة خدمة</h2>
          <div><label className="block mb-1 font-semibold">اسم الخدمة</label>
            <input name="name" required minLength={2} maxLength={80} className="input" /></div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block mb-1 font-semibold">المدة (دقيقة)</label>
              <input name="durationMin" type="number" defaultValue={30} min={5} max={480} step={1} required className="input" /></div>
            <div><label className="block mb-1 font-semibold">السعر (ليرة سورية)</label>
              <input name="price" type="number" step={1} defaultValue={0} min={0} max={1000000000} inputMode="numeric" required className="input" /></div>
          </div>
          <button className="btn w-full">حفظ الخدمة</button>
        </form>
        <div className="lg:col-span-2 space-y-4">
          {services.map((s) => (
            <div key={s.id} className="card flex items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-lg">{s.name}</h3>
                <p className="text-gray-500 text-sm">{s.durationMin} دقيقة — {formatSYP(s.price)} — {s._count.doctors} طبيب — {s._count.appointments} حجز</p>
              </div>
              <form action={deleteService.bind(null, s.id)}>
                <button className="text-red-600 hover:underline text-xs">حذف</button>
              </form>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
