import { ensureDb } from "@/lib/ensure-db";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, patients as patientsT, appointments as appointmentsT } from "@/lib/schema";
import { asc, count, eq } from "drizzle-orm";
import { markNoShows } from "@/lib/no-show";
import { notifications as notificationsT } from "@/lib/schema";
import { desc, eq as eqOp } from "drizzle-orm";
import { markNotificationsRead } from "./actions";
import { runReminders } from "@/lib/reminders";
import Link from "next/link";
import { damascusToday, damascusDayRange, formatDamascusTime } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function DashboardHome() {
  await ensureDb();
  await markNoShows();
  await runReminders().catch(() => null);
  const recentNotifications = await db.select().from(notificationsT)
    .orderBy(desc(notificationsT.id)).limit(8);
  const unreadCount = recentNotifications.filter((n) => !n.read).length;
  const [[{ value: patients }], [{ value: doctors }], [{ value: services }], [{ value: totalAppt }], apptRows] = await Promise.all([
    db.select({ value: count() }).from(patientsT),
    db.select({ value: count() }).from(doctorsT),
    db.select({ value: count() }).from(servicesT),
    db.select({ value: count() }).from(appointmentsT),
    db.select({ appointment: appointmentsT, patient: patientsT, doctor: doctorsT, service: servicesT })
      .from(appointmentsT)
      .innerJoin(patientsT, eq(appointmentsT.patientId, patientsT.id))
      .innerJoin(doctorsT, eq(appointmentsT.doctorId, doctorsT.id))
      .innerJoin(servicesT, eq(appointmentsT.serviceId, servicesT.id))
      .orderBy(asc(appointmentsT.dateTime)),
  ]);
  const appointments = apptRows.map((r) => ({ ...r.appointment, patient: r.patient, doctor: r.doctor, service: r.service }));

  // الحجوزات آخر 7 أيام (للرسم البياني)
  const days: { label: string; count: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0);
    const next = new Date(d); next.setDate(next.getDate() + 1);
    days.push({
      label: d.toLocaleDateString("ar", { weekday: "short" }),
      count: appointments.filter((a) => a.dateTime >= d && a.dateTime < next).length,
    });
  }
  const maxCount = Math.max(...days.map((d) => d.count), 1);

  // إحصائيات الحالة والقنوات
  const confirmed = appointments.filter((a) => a.status === "confirmed").length;
  const cancelled = appointments.filter((a) => a.status === "cancelled").length;
  const done = appointments.filter((a) => a.status === "done").length;
  const noShow = appointments.filter((a) => a.status === "no-show").length;
  const channels = ["chatbot", "telegram", "whatsapp", "dashboard"].map((c) => ({
    c, n: appointments.filter((a) => a.channel === c).length,
  }));

  const range = damascusDayRange(damascusToday());
  const todayAppts = appointments.filter((a) => a.dateTime >= range.start && a.dateTime <= range.end
    && (a.status === "confirmed" || a.status === "no-show"));

  const stats = [
    { label: "المرضى", value: patients, icon: "🧑‍🤝‍🧑" },
    { label: "الأطباء", value: doctors, icon: "👨‍⚕️" },
    { label: "الخدمات", value: services, icon: "🩺" },
    { label: "إجمالي الحجوزات", value: totalAppt, icon: "📅" },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <h1 className="text-2xl md:text-3xl font-bold">الرئيسية</h1>
        <div className="flex gap-2">
          <Link href="/dashboard/reports" className="btn min-h-[44px] leading-[44px]">📊 التقارير</Link>
          <a href="/api/dashboard/backup" className="btn !bg-gray-700 min-h-[44px] leading-[44px]">⬇️ نسخة احتياطية</a>
        </div>
      </div>
      {recentNotifications.length > 0 && (
        <section className="card mb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold">🔔 الإشعارات {unreadCount > 0 && <span className="bg-red-600 text-white text-xs rounded-full px-2 py-0.5">{unreadCount} جديد</span>}</h2>
            {unreadCount > 0 && (
              <form action={markNotificationsRead}><button className="text-teal-700 text-sm font-semibold">تعليم كمقروء</button></form>
            )}
          </div>
          <ul className="space-y-2 text-sm">
            {recentNotifications.map((n) => (
              <li key={n.id} className={n.read ? "text-gray-500" : "font-semibold"}>{n.message}</li>
            ))}
          </ul>
        </section>
      )}

      {/* بطاقات الإحصائيات */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-6 mb-10">
        {stats.map((s) => (
          <div key={s.label} className="card flex items-center gap-4">
            <span className="text-4xl">{s.icon}</span>
            <div><div className="text-3xl font-bold text-teal-700">{s.value}</div>
              <div className="text-gray-500">{s.label}</div></div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6 mb-10">
        {/* رسم بياني: الحجوزات آخر 7 أيام */}
        <div className="card">
          <h2 className="font-bold mb-6">الحجوزات — آخر 7 أيام</h2>
          <div className="flex items-end justify-between gap-2 h-48">
            {days.map((d, i) => (
              <div key={i} className="flex flex-col items-center gap-2 flex-1">
                <span className="text-xs font-bold text-teal-700">{d.count}</span>
                <div className="w-full bg-teal-600 rounded-t-lg transition-all hover:bg-teal-500"
                  style={{ height: `${(d.count / maxCount) * 100}%`, minHeight: d.count ? "8px" : "2px" }} />
                <span className="text-xs text-gray-500">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* حالة الحجوزات + القنوات */}
        <div className="card">
          <h2 className="font-bold mb-6">حالة الحجوزات</h2>
          <div className="space-y-3 mb-8">
            {[["مؤكدة", confirmed, "bg-green-500"], ["منتهية", done, "bg-blue-500"], ["عدم الحضور", noShow, "bg-red-600"], ["ملغاة", cancelled, "bg-red-400"]].map(([label, n, color]) => (
              <div key={label as string}>
                <div className="flex justify-between text-sm mb-1"><span>{label}</span><span className="font-bold">{n}</span></div>
                <div className="h-2 bg-gray-100 rounded-full">
                  <div className={`h-2 rounded-full ${color}`} style={{ width: `${totalAppt ? (Number(n) / totalAppt) * 100 : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
          <h2 className="font-bold mb-4">قنوات الحجز</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            {channels.map(({ c, n }) => (
              <div key={c} className="bg-gray-50 rounded-xl p-3">
                <div className="text-xl font-bold text-teal-700">{n}</div>
                <div className="text-xs text-gray-500">
                  {{ chatbot: "شات بوت", telegram: "تلغرام", whatsapp: "واتساب", dashboard: "يدوي" }[c as string]}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* مواعيد اليوم */}
      <h2 className="text-xl font-bold mb-4">مواعيد اليوم ({todayAppts.length})</h2>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px] text-right text-sm">
          <thead className="text-gray-500 border-b">
            <tr><th className="p-3">#</th><th className="p-3">المريض</th><th className="p-3">الطبيب</th><th className="p-3">الخدمة</th><th className="p-3">الوقت</th><th className="p-3">القناة</th></tr>
          </thead>
          <tbody>
            {todayAppts.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-gray-400">لا توجد مواعيد اليوم 🎉</td></tr>
            )}
            {todayAppts.map((a) => (
              <tr key={a.id} className={`border-b last:border-0 ${a.status === "no-show" ? "bg-red-50 text-red-800" : ""}`}>
                <td className="p-3">{a.id}</td>
                <td className="p-3">{a.patient.name}</td>
                <td className="p-3">د. {a.doctor.name}</td>
                <td className="p-3">{a.service.name}</td>
                <td className="p-3 font-bold">{formatDamascusTime(a.dateTime)}</td>
                <td className="p-3">{a.status === "no-show"
                    ? <span className="bg-red-600 text-white font-bold px-2 py-1 rounded-full text-xs">عدم الحضور</span>
                    : <span className="bg-teal-100 text-teal-800 px-2 py-1 rounded-full text-xs">{a.channel}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
