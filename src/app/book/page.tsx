import Link from "next/link";
import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, slots as slotsT } from "@/lib/schema";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import Flash from "@/components/Flash";
import BottomNav from "@/components/BottomNav";
import { publicBook, joinWaitlist } from "./actions";
import { damascusToday, damascusDayRange, formatDamascusTime } from "@/lib/time";
import { ensureAutoSlots, getSettings, DAY_NAMES } from "@/lib/clinic";
import { formatSYP } from "@/lib/validate";

export const dynamic = "force-dynamic";

export default async function BookPage({
  searchParams,
}: {
  searchParams: { doctor?: string; service?: string; date?: string; error?: string; ok?: string; cancel?: string };
}) {
  await ensureDb();
  await ensureAutoSlots();
  const [doctors, services, cfg] = await Promise.all([
    db.select().from(doctorsT), db.select().from(servicesT), getSettings(),
  ]);
  const today = damascusToday();
  const reqDoctor = /^\d{1,10}$/.test(searchParams.doctor ?? "") ? Number(searchParams.doctor) : 0;
  const doctorId = doctors.some((d) => d.id === reqDoctor) ? reqDoctor : (doctors[0]?.id ?? 0);
  const reqService = /^\d{1,10}$/.test(searchParams.service ?? "") ? Number(searchParams.service) : 0;
  const serviceId = services.some((s) => s.id === reqService) ? reqService : (services[0]?.id ?? 0);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.date ?? "") && searchParams.date! >= today
    ? searchParams.date! : today;
  const range = damascusDayRange(date);
  const daySlots = doctorId
    ? await db.select().from(slotsT)
        .where(and(eq(slotsT.doctorId, doctorId),
          gte(slotsT.dateTime, range.start), lte(slotsT.dateTime, range.end)))
        .orderBy(asc(slotsT.dateTime)).limit(200)
    : [];
  const now = Date.now();
  const freeCount = daySlots.filter((s) => !s.booked && s.dateTime.getTime() > now).length;
  const cancelToken = /^[a-f0-9]{64}$/.test(searchParams.cancel ?? "") ? searchParams.cancel : "";

  return (
    <main className="max-w-4xl mx-auto px-4 py-8 pb-32 md:pb-12">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl md:text-3xl font-bold">حجز موعد 🏥</h1>
        <Link href="/" className="text-teal-700 font-semibold">الرئيسية</Link>
      </div>
      <Flash error={searchParams.error} ok={searchParams.ok} />
      {cancelToken && (
        <div className="card mb-6 border border-amber-300 bg-amber-50">
          <p className="font-bold mb-1">رابط إلغاء/تأجيل حجزك الخاص — احفظه:</p>
          <Link href={`/cancel/${cancelToken}`} className="text-teal-800 underline break-all" dir="ltr">
            /cancel/{cancelToken.slice(0, 16)}…
          </Link>
        </div>
      )}

      <form className="card mb-6 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end" action="/book">
        <div><label className="block text-sm mb-1">الطبيب</label>
          <select name="doctor" defaultValue={String(doctorId)} className="input">
            {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name} — {d.specialty}</option>)}
          </select></div>
        <div><label className="block text-sm mb-1">الخدمة</label>
          <select name="service" defaultValue={String(serviceId)} className="input">
            {services.map((s) => <option key={s.id} value={s.id}>{s.name} — {formatSYP(s.price)}</option>)}
          </select></div>
        <div><label className="block text-sm mb-1">التاريخ</label>
          <input name="date" type="date" defaultValue={date} min={today} className="input" /></div>
        <button className="btn min-h-[44px]">عرض الأوقات</button>
      </form>

      <p className="text-sm text-gray-500 mb-3">
        الدوام {cfg.workStart}–{cfg.workEnd}، العطلة {DAY_NAMES[cfg.dayOff]}.
        الأخضر متاح للحجز، الأحمر محجوز.
      </p>

      <form action={publicBook} className="card mb-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block mb-1 font-semibold">الاسم الكامل</label>
            <input name="name" required minLength={2} maxLength={80} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف السوري</label>
            <input name="phone" required className="input" dir="ltr" placeholder="09xxxxxxxx"
              pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx"
              maxLength={13} inputMode="tel" /></div>
        </div>
        <input type="hidden" name="serviceId" value={serviceId} />
        {daySlots.length === 0 && (
          <p className="text-center text-gray-400 py-6">لا أوقات بهذا اليوم (عطلة أو خارج الدوام) — جرّب يوماً آخر أو سجّل بالانتظار تحت.</p>
        )}
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {daySlots.map((s) => {
            const past = s.dateTime.getTime() <= now;
            const taken = s.booked || past;
            return (
              <button key={s.id} name="slotId" value={s.id} disabled={taken}
                className={`rounded-xl p-3 text-center text-sm min-h-[52px] font-bold border ${
                  taken
                    ? "bg-red-50 border-red-200 text-red-500 cursor-not-allowed"
                    : "bg-green-50 border-green-300 text-green-700 hover:bg-green-600 hover:text-white transition"}`}>
                {formatDamascusTime(s.dateTime)}
                <span className="block text-xs font-normal">{s.booked ? "محجوز" : past ? "مضى" : "متاح"}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-gray-400">اضغط الوقت الأخضر لإتمام الحجز باسمك ورقمك أعلاه.</p>
      </form>

      <form id="waitlist" action={joinWaitlist} className="card space-y-4">
        <h2 className="font-bold text-lg">⏳ قائمة الانتظار {freeCount === 0 && daySlots.length > 0 ? "(اليوم ممتلئ)" : ""}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div><label className="block mb-1 font-semibold">الاسم</label>
            <input name="name" required minLength={2} maxLength={80} className="input" /></div>
          <div><label className="block mb-1 font-semibold">الهاتف السوري</label>
            <input name="phone" required className="input" dir="ltr" placeholder="09xxxxxxxx"
              pattern="(09[0-9]{8}|\+9639[0-9]{8})" title="رقم سوري: 09xxxxxxxx أو +9639xxxxxxxx"
              maxLength={13} inputMode="tel" /></div>
          <div><label className="block mb-1 font-semibold">الطبيب</label>
            <select name="doctorId" defaultValue={String(doctorId)} className="input">
              {doctors.map((d) => <option key={d.id} value={d.id}>د. {d.name}</option>)}
            </select></div>
          <div><label className="block mb-1 font-semibold">الخدمة</label>
            <select name="serviceId" defaultValue={String(serviceId)} className="input">
              {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><label className="block mb-1 font-semibold">التاريخ المفضل (اختياري)</label>
            <input name="preferredDate" type="date" min={today} className="input" /></div>
        </div>
        <button className="btn w-full min-h-[44px]">سجّلني بالانتظار</button>
      </form>
      <BottomNav variant="public" />
    </main>
  );
}
