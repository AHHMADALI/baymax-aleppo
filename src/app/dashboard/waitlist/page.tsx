import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { waitlist as waitlistT, doctors as doctorsT, services as servicesT, slots as slotsT } from "@/lib/schema";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import Flash from "@/components/Flash";
import { convertWaitlist, deleteWaitlist } from "../actions";
import { formatDamascusDateTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function WaitlistPage({
  searchParams,
}: {
  searchParams: { error?: string; ok?: string };
}) {
  await ensureDb();
  const [entries, doctors, services, freeSlots] = await Promise.all([
    db.select().from(waitlistT).where(eq(waitlistT.status, "waiting")).orderBy(desc(waitlistT.id)).limit(200),
    db.select().from(doctorsT),
    db.select().from(servicesT),
    db.select().from(slotsT)
      .where(and(eq(slotsT.booked, false), gt(slotsT.dateTime, new Date())))
      .orderBy(asc(slotsT.dateTime)).limit(100),
  ]);
  const doctorName = (id: number | null) => doctors.find((d) => d.id === id)?.name ?? "أي طبيب";
  const serviceName = (id: number | null) => services.find((s) => s.id === id)?.name ?? "—";

  return (
    <div>
      <h1 className="text-2xl md:text-3xl font-bold mb-6">قائمة الانتظار ({entries.length})</h1>
      <Flash error={searchParams.error} ok={searchParams.ok} />
      {entries.length === 0 && <div className="card text-center text-gray-400 py-10">لا أحد بالانتظار 🎉</div>}
      <div className="space-y-4">
        {entries.map((e) => (
          <div key={e.id} className="card">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="font-bold text-lg">{e.name}</span>
                <span className="text-gray-500 text-sm" dir="ltr"> {e.phone}</span>
              </div>
              <span className="text-sm text-gray-500">
                د. {doctorName(e.doctorId)} — {serviceName(e.serviceId)}
                {e.preferredDate ? ` — يفضل ${e.preferredDate}` : ""}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <form action={convertWaitlist.bind(null, e.id)} className="flex flex-col sm:flex-row gap-2 flex-1">
                <select name="slotId" required className="input flex-1">
                  {freeSlots
                    .filter((s) => !e.doctorId || s.doctorId === e.doctorId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        د. {doctorName(s.doctorId)} — {formatDamascusDateTime(s.dateTime)}
                      </option>
                    ))}
                </select>
                <button className="btn min-h-[44px]">تحويل لحجز ✅</button>
              </form>
              <form action={deleteWaitlist.bind(null, e.id)}>
                <button className="btn !bg-gray-500 min-h-[44px] w-full sm:w-auto">حذف</button>
              </form>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
