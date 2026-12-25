import { db } from "@/lib/db";
import { addDoctor, deleteDoctor } from "../actions";

export default async function DoctorsPage() {
  const [services, doctors] = await Promise.all([
    db.service.findMany(),
    db.doctor.findMany({ include: { services: true, _count: { select: { slots: true } } } }),
  ]);
  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">الأطباء</h1>
      <div className="grid lg:grid-cols-3 gap-6">
        <form action={addDoctor} encType="multipart/form-data" className="card space-y-4 h-fit">
          <h2 className="font-bold text-lg">➕ إضافة طبيب</h2>
          <div><label className="block mb-1 font-semibold">اسم الطبيب</label>
            <input name="name" required className="input" /></div>
          <div><label className="block mb-1 font-semibold">الاختصاص</label>
            <input name="specialty" required className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف (اختياري)</label>
            <input name="phone" className="input" dir="ltr" /></div>
          <div><label className="block mb-1 font-semibold">الصورة الشخصية للطبيب (اختياري)</label>
            <input name="image" type="file" accept="image/jpeg,image/png,image/webp" className="input" />
            <p className="text-xs text-gray-400 mt-1">JPG أو PNG أو WEBP · حتى 2MB</p></div>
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
                {d.imageUrl ? <img src={d.imageUrl} alt={`د. ${d.name}`} className="doctor-admin-avatar" /> : <div className="doctor-admin-avatar doctor-admin-placeholder">👨‍⚕️</div>}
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
