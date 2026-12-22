import { ensureDb } from "@/lib/ensure-db";
import Link from "next/link";
import { db } from "@/lib/db";
import { doctors as doctorsT, services as servicesT, appointments } from "@/lib/schema";
import { count } from "drizzle-orm";
import BottomNav from "@/components/BottomNav";
import { formatSYP } from "@/lib/validate";

export const dynamic = "force-dynamic";

export default async function Landing() {
  await ensureDb();
  const [doctors, services, [{ value: totalBookings }]] = await Promise.all([
    db.select().from(doctorsT), db.select().from(servicesT),
    db.select({ value: count() }).from(appointments),
  ]);
  return (
    <main className="pb-28 md:pb-0">
      {/* Hero */}
      <section className="bg-gradient-to-l from-teal-800 to-teal-600 text-white">
        <nav className="max-w-6xl mx-auto flex items-center justify-between p-6">
          <h1 className="text-2xl font-bold">🏥 عيادة الشفاء</h1>
          <Link href="/dashboard" className="bg-white text-teal-800 px-4 py-2 rounded-lg font-semibold">لوحة التحكم</Link>
        </nav>
        <div className="max-w-6xl mx-auto px-6 pb-20 pt-10 text-center">
          <h2 className="text-4xl md:text-5xl font-extrabold mb-4">احجز موعدك في دقيقة واحدة</h2>
          <p className="text-teal-100 text-lg mb-8">حجز تلقائي عبر الشات بوت — تلغرام — واتساب — أو من الموقع مباشرة</p>
          <a href="/book" className="bg-white text-teal-800 px-8 py-3 rounded-xl text-lg font-bold shadow-lg hover:scale-105 transition inline-block">
            ابدأ الحجز الآن 🤖
          </a>
          <p className="mt-3 text-sm text-teal-200">أكثر من {totalBookings} حجز تم عبر النظام</p>
        </div>
      </section>

      {/* Services */}
      <section className="max-w-6xl mx-auto px-6 py-16">
        <h3 className="text-3xl font-bold text-center mb-10 text-gray-800">خدماتنا</h3>
        <div className="grid md:grid-cols-3 gap-6">
          {services.map((s) => (
            <div key={s.id} className="card text-center hover:shadow-lg transition">
              <div className="text-4xl mb-3">🦷</div>
              <h4 className="font-bold text-xl mb-1">{s.name}</h4>
              <p className="text-gray-500">{s.durationMin} دقيقة — {formatSYP(s.price)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Doctors */}
      <section className="bg-white py-16">
        <div className="max-w-6xl mx-auto px-6">
          <h3 className="text-3xl font-bold text-center mb-10 text-gray-800">أطباؤنا</h3>
          <div className="grid md:grid-cols-2 gap-6">
            {doctors.map((d) => (
              <div key={d.id} className="card flex items-center gap-4">
                <div className="w-16 h-16 rounded-full bg-teal-100 flex items-center justify-center text-2xl">👨‍⚕️</div>
                <div>
                  <h4 className="font-bold text-lg">د. {d.name}</h4>
                  <p className="text-gray-500">{d.specialty}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Chatbot intro */}
      <section id="chatbot" className="max-w-3xl mx-auto px-6 py-16 text-center">
        <h3 className="text-3xl font-bold mb-4 text-gray-800">الشات بوت الذكي</h3>
        <p className="text-gray-600 mb-6">اضغط على أيقونة الشات أسفل يسار الشاشة وسيقودك البوت خطوة بخطوة: الخدمة ← الطبيب ← التاريخ ← الوقت ← تأكيد.</p>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div className="card">🌐<br />شات الموقع</div>
          <div className="card">✈️<br />بوت تلغرام</div>
          <div className="card">💬<br />بوت واتساب</div>
        </div>
      </section>
      <BottomNav variant="public" />
    </main>
  );
}
