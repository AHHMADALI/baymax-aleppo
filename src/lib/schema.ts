import { sqliteTable, integer, text, real, primaryKey, unique } from "drizzle-orm/sqlite-core";

export const doctors = sqliteTable("Doctor", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  phone: text("phone"),
});

export const services = sqliteTable("Service", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  durationMin: integer("durationMin").notNull().default(30),
  price: real("price").notNull().default(0),
});

/** علاقة كثير-لكثير بين الأطباء والخدمات (كانت ضمنية في Prisma) */
export const doctorServices = sqliteTable(
  "DoctorService",
  {
    doctorId: integer("doctorId").notNull().references(() => doctors.id),
    serviceId: integer("serviceId").notNull().references(() => services.id),
  },
  (t) => [primaryKey({ columns: [t.doctorId, t.serviceId] })]
);

export const patients = sqliteTable("Patient", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull().unique(),
  notes: text("notes"),
  allergies: text("allergies"),
  chronicDiseases: text("chronicDiseases"),
  medicalNotes: text("medicalNotes"),
});

export const slots = sqliteTable(
  "Slot",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    doctorId: integer("doctorId").notNull().references(() => doctors.id),
    dateTime: integer("dateTime", { mode: "timestamp" }).notNull(),
    booked: integer("booked", { mode: "boolean" }).notNull().default(false),
  },
  // الوقت فريد لكل طبيب لحالو، حتى يقدر طبيبين يتشاركوا نفس الوقت
  (t) => [unique("Slot_doctorId_dateTime_unique").on(t.doctorId, t.dateTime)]
);

export const appointments = sqliteTable("Appointment", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  patientId: integer("patientId").notNull().references(() => patients.id),
  doctorId: integer("doctorId").notNull().references(() => doctors.id),
  serviceId: integer("serviceId").notNull().references(() => services.id),
  slotId: integer("slotId").unique(),
  dateTime: integer("dateTime", { mode: "timestamp" }).notNull(),
  status: text("status").notNull().default("confirmed"), // confirmed | cancelled | done | no-show
  channel: text("channel").notNull().default("dashboard"), // dashboard | chatbot | telegram | whatsapp | web
  price: integer("price").notNull().default(0), // ليرة سورية، لقطة سعر الخدمة وقت الحجز
  paid: integer("paid").notNull().default(0),   // المدفوع بالليرة
  cancelTokenHash: text("cancelTokenHash").unique(),
  contactRef: text("contactRef"), // معرّف تلغرام/واتساب للتذكير
  reminderSentAt: integer("reminderSentAt", { mode: "timestamp" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

/** إعدادات الدوام وتوليد الأوقات التلقائي (صف واحد id=1) */
export const clinicSettings = sqliteTable("ClinicSettings", {
  id: integer("id").primaryKey(),
  workStart: text("workStart").notNull().default("10:00"),
  workEnd: text("workEnd").notNull().default("21:00"),
  slotMinutes: integer("slotMinutes").notNull().default(30),
  dayOff: integer("dayOff").notNull().default(5), // 0=الأحد ... 5=الجمعة
  horizonDays: integer("horizonDays").notNull().default(30),
});

export const waitlist = sqliteTable("Waitlist", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  doctorId: integer("doctorId").references(() => doctors.id),
  serviceId: integer("serviceId").references(() => services.id),
  preferredDate: text("preferredDate"),
  status: text("status").notNull().default("waiting"), // waiting | booked | removed
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});

export const notifications = sqliteTable("Notification", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  type: text("type").notNull(),
  message: text("message").notNull(),
  appointmentId: integer("appointmentId"),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});
