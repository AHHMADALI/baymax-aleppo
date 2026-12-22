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
  status: text("status").notNull().default("confirmed"), // confirmed | cancelled | done
  channel: text("channel").notNull().default("dashboard"), // dashboard | chatbot | telegram | whatsapp
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull().$defaultFn(() => new Date()),
});
