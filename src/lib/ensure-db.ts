// تهيئة قاعدة البيانات والبيانات التجريبية عند أول طلب
let ready: Promise<void> | null = null;

export function ensureDb(): Promise<void> {
  ready ??= (async () => {
    const { createClient } = await import("@libsql/client");
      const { db } = await import("./db");
      const { doctors, services, doctorServices, slots, patients } = await import("./schema");
      const client = createClient({
        url: process.env.NODE_ENV === "production" ? (process.env.DATABASE_URL || "file:./dev.db").replace("file:./", "file:/tmp/") : (process.env.DATABASE_URL || "file:./dev.db"),
        authToken: process.env.DATABASE_AUTH_TOKEN,
      });
      const sql = "CREATE TABLE IF NOT EXISTS \"Doctor\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"specialty\" TEXT NOT NULL,\n  \"phone\" TEXT\n);\nCREATE TABLE IF NOT EXISTS \"Service\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"durationMin\" INTEGER NOT NULL DEFAULT 30,\n  \"price\" REAL NOT NULL DEFAULT 0\n);\nCREATE TABLE IF NOT EXISTS \"DoctorService\" (\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"serviceId\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\"),\n  PRIMARY KEY (\"doctorId\", \"serviceId\")\n);\nCREATE TABLE IF NOT EXISTS \"Patient\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"name\" TEXT NOT NULL,\n  \"phone\" TEXT NOT NULL UNIQUE,\n  \"notes\" TEXT\n);\nCREATE TABLE IF NOT EXISTS \"Slot\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"dateTime\" INTEGER NOT NULL,\n  \"booked\" INTEGER NOT NULL DEFAULT 0,\n  UNIQUE (\"doctorId\", \"dateTime\")\n);\nCREATE TABLE IF NOT EXISTS \"Appointment\" (\n  \"id\" INTEGER PRIMARY KEY AUTOINCREMENT,\n  \"patientId\" INTEGER NOT NULL REFERENCES \"Patient\"(\"id\"),\n  \"doctorId\" INTEGER NOT NULL REFERENCES \"Doctor\"(\"id\"),\n  \"serviceId\" INTEGER NOT NULL REFERENCES \"Service\"(\"id\"),\n  \"slotId\" INTEGER UNIQUE,\n  \"dateTime\" INTEGER NOT NULL,\n  \"status\" TEXT NOT NULL DEFAULT 'confirmed',\n  \"channel\" TEXT NOT NULL DEFAULT 'dashboard',\n  \"createdAt\" INTEGER NOT NULL\n);\n";
      for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
        await client.execute(stmt);
      }
      // ترحيلات إضافية لقواعد موجودة أصلاً
      const extraTables = [
        `CREATE TABLE IF NOT EXISTS "ClinicSettings" ("id" INTEGER PRIMARY KEY, "workStart" TEXT NOT NULL DEFAULT '10:00', "workEnd" TEXT NOT NULL DEFAULT '21:00', "slotMinutes" INTEGER NOT NULL DEFAULT 30, "dayOff" INTEGER NOT NULL DEFAULT 5, "horizonDays" INTEGER NOT NULL DEFAULT 30)`,
        `CREATE TABLE IF NOT EXISTS "Waitlist" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "name" TEXT NOT NULL, "phone" TEXT NOT NULL, "doctorId" INTEGER REFERENCES "Doctor"("id"), "serviceId" INTEGER REFERENCES "Service"("id"), "preferredDate" TEXT, "status" TEXT NOT NULL DEFAULT 'waiting', "createdAt" INTEGER NOT NULL)`,
        `CREATE TABLE IF NOT EXISTS "Notification" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "type" TEXT NOT NULL, "message" TEXT NOT NULL, "appointmentId" INTEGER, "read" INTEGER NOT NULL DEFAULT 0, "createdAt" INTEGER NOT NULL)`,
      ];
      for (const stmt of extraTables) await client.execute(stmt);
      const addCols: [string, string, string][] = [
        ["Patient", "allergies", "TEXT"], ["Patient", "chronicDiseases", "TEXT"], ["Patient", "medicalNotes", "TEXT"],
        ["Appointment", "price", "INTEGER NOT NULL DEFAULT 0"], ["Appointment", "paid", "INTEGER NOT NULL DEFAULT 0"],
        ["Appointment", "cancelTokenHash", "TEXT"], ["Appointment", "contactRef", "TEXT"],
        ["Appointment", "reminderSentAt", "INTEGER"],
      ];
      for (const [table, col, type] of addCols) {
        const info = await client.execute(`PRAGMA table_info("${table}")`);
        if (!info.rows.some((r: any) => r.name === col))
          await client.execute(`ALTER TABLE "${table}" ADD COLUMN "${col}" ${type}`);
      }
      await client.execute(`CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_cancelTokenHash_unique" ON "Appointment" ("cancelTokenHash")`);
      const existing = await db.select().from(doctors).limit(1);
      if (existing.length > 0) {
        const { ensureAutoSlots } = await import("./clinic");
        await ensureAutoSlots();
        return;
      }
      const [d1] = await db.insert(doctors).values({ name: "أحمد الخطيب", specialty: "أسنان", phone: "+963900000001" }).returning();
        const [d2] = await db.insert(doctors).values({ name: "سارة منصور", specialty: "جلدية", phone: "+963900000002" }).returning();
        const [s1] = await db.insert(services).values({ name: "كشف وفحص", durationMin: 20, price: 50000 }).returning();
        const [s2] = await db.insert(services).values({ name: "تنظيف أسنان", durationMin: 45, price: 150000 }).returning();
        const [s3] = await db.insert(services).values({ name: "جلسة ليزر", durationMin: 60, price: 300000 }).returning();
        await db.insert(doctorServices).values([
          { doctorId: d1.id, serviceId: s1.id },
          { doctorId: d1.id, serviceId: s2.id },
          { doctorId: d2.id, serviceId: s3.id },
          { doctorId: d2.id, serviceId: s1.id },
        ]);
        const { ensureAutoSlots } = await import("./clinic");
        await ensureAutoSlots(true);
        await db.insert(patients).values({ name: "مريض تجريبي", phone: "+963900000099" }).onConflictDoNothing();
      console.log("✅ قاعدة البيانات جاهزة ومزروعة");
  })();
  // إن فشلت التهيئة لا نعلّق على وعد مرفوض للأبد
  ready.catch(() => { ready = null; });
  return ready;
}
