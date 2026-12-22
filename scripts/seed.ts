import { db } from "../src/lib/db";
import { doctors, services, doctorServices, slots, patients } from "../src/lib/schema";

async function main() {
  const existing = await db.select().from(doctors).limit(1);
  if (existing.length > 0) { console.log("البيانات موجودة، تخطي الـ seed"); return; }
  const [d1] = await db.insert(doctors).values({ name: "أحمد الخطيب", specialty: "أسنان", phone: "+963900000001" }).returning();
  const [d2] = await db.insert(doctors).values({ name: "سارة منصور", specialty: "جلدية", phone: "+963900000002" }).returning();
  const [s1] = await db.insert(services).values({ name: "كشف وفحص", durationMin: 20, price: 10 }).returning();
  const [s2] = await db.insert(services).values({ name: "تنظيف أسنان", durationMin: 45, price: 30 }).returning();
  const [s3] = await db.insert(services).values({ name: "جلسة ليزر", durationMin: 60, price: 80 }).returning();
  await db.insert(doctorServices).values([
    { doctorId: d1.id, serviceId: s1.id },
    { doctorId: d1.id, serviceId: s2.id },
    { doctorId: d2.id, serviceId: s3.id },
    { doctorId: d2.id, serviceId: s1.id },
  ]);
  // توليد مواعيد للأيام الثلاثة القادمة (10:00 - 14:00 كل 30 دقيقة)
  // ملاحظة: dateTime فريد عالمياً كما في مخطط Prisma الأصلي،
  // فالطبيب الثاني يتجاوز الأوقات المحجوزة للأول بـ onConflictDoNothing
  for (const doc of [d1, d2]) {
    for (let d = 1; d <= 3; d++) {
      const day = new Date(); day.setDate(day.getDate() + d);
      for (let h = 10; h < 14; h++) {
        for (const m of [0, 30]) {
          const dt = new Date(day); dt.setHours(h, m, 0, 0);
          await db.insert(slots).values({ doctorId: doc.id, dateTime: dt }).onConflictDoNothing();
        }
      }
    }
  }
  await db.insert(patients).values({ name: "مريض تجريبي", phone: "+963900000099" }).onConflictDoNothing();
  console.log("✅ انزرعت البيانات التجريبية");
}
main().then(() => process.exit(0));
