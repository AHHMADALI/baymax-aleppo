import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, slots as slotsT } from "@/lib/schema";
import { and, asc, eq, gte, lte } from "drizzle-orm";

export const dynamic = "force-dynamic";
import { generateSlots, deleteSlot, saveSettings } from "../actions";
import { getSettings, ensureAutoSlots, DAY_NAMES } from "@/lib/clinic";
import Flash from "@/components/Flash";
import { damascusToday, damascusDayRange, formatDamascusTime } from "@/lib/time";

export default async function SlotsPage({ searchParams }: { searchParams: { doctor?: string; date?: string; error?: string; ok?: string } }) {
  await ensureDb();
  await ensureAutoSlots();
  const cfg = await getSettings();
  const doctors = await db.select().from(doctorsT);
  const today = damascusToday();
  const reqDoctor = /^\d{1,10}$/.test(searchParams.doctor ?? "") ? Number(searchParams.doctor) : 0;
  const doctorId = doctors.some((d) => d.id === reqDoctor) ? reqDoctor : (doctors[0]?.id ?? 0);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") ? searchParams.date! : today;
  const range = damascusDayRange(date);
  const slots = doctorId
    ? await db.select().from(slotsT)
        .where(and(eq(slotsT.doctorId, doctorId),
          gte(slotsT.dateTime, range.start), lte(slotsT.dateTime, range.end)))
        .orderBy(asc(slotsT.dateTime)).limit(500)
    : [];

  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">الأوقات المتاحة</h1>
      <Flash error={searchParams.error} ok={searchParams.ok} />

      {/* إعدادات الدوام والتوليد التلقائي */}
      <form action={saveSettings} className="card mb-6 grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
        <div className="col-span-2 md:col-span-6 font-bold">⚙️ الدوام والتوليد التلقائي — كل يوم عدا العطلة، لأفق الأيام القادمة</div>
        <div><label className="block text-sm mb-1">من ساعة</label>
          <input name="workStart" type="time" defaultValue={cfg.workStart} required className="input" /></div>
        <div><label className="block text-sm mb-1">إلى ساعة</label>
          <input name="workEnd" type="time" defaultValue={cfg.workEnd} required className="input" /></div>
        <div><label className="block text-sm mb-1">مدة الموعد (دقيقة)</label>
          <input name="slotMinutes" type="number" defaultValue={cfg.slotMinutes} min={5} max={240} required className="input" /></div>
        <div><label className="block text-sm mb-1">يوم العطلة</label>
          <select name="dayOff" defaultValue={String(cfg.dayOff)} className="input">
            {DAY_NAMES.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select></div>
        <div><label className="block text-sm mb-1">أفق التوليد (يوم)</label>
          <input name="horizonDays" type="number" defaultValue={cfg.horizonDays} min={1} max={60} required className="input" /></div>
        <button className="btn min-h-[44px]">حفظ وتوليد</button>
      </form>

      {/* توليد يدوي إضافي */}
      <form action={generateSlots} className="card mb-8 grid md:grid-cols-6 gap-3 items-end">
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctorId" className="input">{doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}</select></div>
        <div><label className="block text-sm mb-1">من تاريخ</label>
          <input name="startDate" type="date" defaultValue={today} min={today} required className="input" /></div>
        <div><label className="block text-sm mb-1">إلى تاريخ</label>
          <input name="endDate" type="date" defaultValue={today} min={today} required className="input" /></div>
        <div><label className="block text-sm mb-1">من ساعة</label>
          <input name="fromTime" type="time" defaultValue="10:00" required className="input" /></div>
        <div><label className="block text-sm mb-1">إلى ساعة</label>
          <input name="toTime" type="time" defaultValue="14:00" required className="input" /></div>
        <div><label className="block text-sm mb-1">كل (دقيقة)</label>
          <input name="stepMin" type="number" defaultValue={30} min={5} max={240} step={1} required className="input" /></div>
        <button className="btn md:col-span-6">⚡ توليد يدوي إضافي</button>
      </form>

      {/* فلتر العرض */}
      <form className="card mb-6 grid md:grid-cols-3 gap-3 items-end" action="/dashboard/slots">
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctor" defaultValue={String(doctorId)} className="input">
            {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}
          </select></div>
        <div><label className="block text-sm mb-1">التاريخ</label>
          <input name="date" type="date" defaultValue={date} className="input" /></div>
        <button className="btn">عرض</button>
      </form>

      {/* شبكة الأوقات */}
      <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
        {slots.map((s) => (
          <div key={s.id} className={`rounded-xl p-3 text-center text-sm relative group ${
            s.booked ? "bg-red-50 border border-red-200 text-red-500" : "bg-green-50 border border-green-200 text-green-700"}`}>
            <div className="font-bold">{formatDamascusTime(s.dateTime)}</div>
            <div className="text-xs">{s.booked ? "محجوز" : "متاح"}</div>
            {!s.booked && (
              <form action={deleteSlot.bind(null, s.id)}>
                <button className="absolute -top-2 -left-2 w-6 h-6 bg-red-600 text-white rounded-full text-xs opacity-0 group-hover:opacity-100 transition">✕</button>
              </form>
            )}
          </div>
        ))}
        {slots.length === 0 && <p className="col-span-full text-center text-gray-400 py-8">لا توجد أوقات في هذا اليوم — ولّدها من الأعلى ⚡</p>}
      </div>
    </div>
  );
}
