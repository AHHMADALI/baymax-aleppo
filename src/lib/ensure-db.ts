// تهيئة قاعدة البيانات والبيانات التجريبية عند أول طلب
let ready: Promise<void> | null = null;

export function ensureDb(): Promise<void> {
  ready ??= (async () => {
    const { createClient } = await import("@libsql/client");
      const { db } = await import("./db");
      const { doctors, services, doctorServices, slots, patients } = await import("./schema");
      const client = createClient({
        url: process.env.DATABASE_URL || "file:./dev.db",
        authToken: process.env.DATABASE_AUTH_TOKEN,
      });
      const sql = "CREATE TABLE IF NOT EXISTS \"Doctor\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"specialty\" TEXT NOT NULL,\n  \"phone\" TEXT\n);\nCREATE TABLE IF NOT EXISTS \"Service\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"durationMin\" INTEGER NOT NULL DEFAULT 30,\n  \"price\" REAL NOT NULL DEFAULT 0\n);\nCREATE TABLE IF NOT EXISTS \"DoctorService\" (\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"serviceId\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\"),\n  PRIMARY KEY (\"doctorId\", \"serviceId\")\n);\nCREATE TABLE IF NOT EXISTS \"Patient\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"phone\" TEXT NOT NULL UNIQUE,\n  \"notes\" TEXT\n);\nCREATE TABLE IF NOT EXISTS \"Slot\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"dateTime\" INTEGER NOT NULL,\n  \"booked\" INTEGER NOT NULL DEFAULT 0,\n  UNIQUE (\"doctorId\", \"dateTime\")\n);\nCREATE TABLE IF NOT EXISTS \"Appointment\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\"),\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"serviceId\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\"),\n  \"slotId\" INTEGER UNIQUE,\n  \"dateTime\" INTEGER NOT NULL,\n  \"status\" TEXT NOT NULL DEFAULT 'confirmed',\n  \"channel\" TEXT NOT NULL DEFAULT 'dashboard',\n  \"createdAt\" INTEGER NOT NULL\n);\n";
      for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
        await client.execute(stmt);
      }
      const existing = await db.select().from(doctors).limit(1);
      if (existing.length > 0) return;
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
        // توليد مواعيد للأيام الثلاثة القادمة بتوقيت دمشق (10:00 - 14:00 كل 30 دقيقة)
        const { damascusToday, damascusToUtc } = await import("./time");
        const [ty, tm, td] = damascusToday().split("-").map(Number);
        for (const doc of [d1, d2]) {
          for (let d = 1; d <= 3; d++) {
            const day = new Date(Date.UTC(ty, tm - 1, td + d));
            const dayStr = day.toISOString().slice(0, 10);
            for (let h = 10; h < 14; h++) {
              for (const m of [0, 30]) {
                const dt = damascusToUtc(dayStr, `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
                await db.insert(slots).values({ doctorId: doc.id, dateTime: dt }).onConflictDoNothing();
              }
            }
          }
        }
        await db.insert(patients).values({ name: "مريض تجريبي", phone: "+963900000099" }).onConflictDoNothing();
      console.log("✅ قاعدة البيانات جاهزة ومزروعة");
  })();
  // إن فشلت التهيئة لا نعلّق على وعد مرفوض للأبد
  ready.catch(() => { ready = null; });
  return ready;
}
