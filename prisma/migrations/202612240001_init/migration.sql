CREATE TABLE "User" (
  "id" SERIAL NOT NULL, "name" TEXT NOT NULL, "email" TEXT NOT NULL, "passwordHash" TEXT NOT NULL,
  "role" TEXT NOT NULL DEFAULT 'receptionist', "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE TABLE "Doctor" ("id" SERIAL NOT NULL, "name" TEXT NOT NULL, "specialty" TEXT NOT NULL, "phone" TEXT, CONSTRAINT "Doctor_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Service" ("id" SERIAL NOT NULL, "name" TEXT NOT NULL, "durationMin" INTEGER NOT NULL DEFAULT 30, "price" DOUBLE PRECISION NOT NULL DEFAULT 0, CONSTRAINT "Service_pkey" PRIMARY KEY ("id"));
CREATE TABLE "Patient" ("id" SERIAL NOT NULL, "name" TEXT NOT NULL, "phone" TEXT NOT NULL, "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "Patient_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Patient_phone_key" ON "Patient"("phone");
CREATE TABLE "Slot" ("id" SERIAL NOT NULL, "doctorId" INTEGER NOT NULL, "dateTime" TIMESTAMP(3) NOT NULL, "booked" BOOLEAN NOT NULL DEFAULT false, CONSTRAINT "Slot_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Slot_doctorId_dateTime_key" ON "Slot"("doctorId", "dateTime");
CREATE TABLE "Appointment" (
  "id" SERIAL NOT NULL, "patientId" INTEGER NOT NULL, "doctorId" INTEGER NOT NULL, "serviceId" INTEGER NOT NULL,
  "slotId" INTEGER, "dateTime" TIMESTAMP(3) NOT NULL, "status" TEXT NOT NULL DEFAULT 'confirmed',
  "channel" TEXT NOT NULL DEFAULT 'dashboard', "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Appointment_slotId_key" ON "Appointment"("slotId");
CREATE INDEX "Appointment_dateTime_status_idx" ON "Appointment"("dateTime", "status");
CREATE INDEX "Appointment_patientId_idx" ON "Appointment"("patientId");
CREATE INDEX "Appointment_doctorId_dateTime_idx" ON "Appointment"("doctorId", "dateTime");
CREATE TABLE "_DoctorToService" (
  "A" INTEGER NOT NULL, "B" INTEGER NOT NULL
);
CREATE UNIQUE INDEX "_DoctorToService_AB_unique" ON "_DoctorToService"("A", "B");
CREATE INDEX "_DoctorToService_B_index" ON "_DoctorToService"("B");
CREATE TABLE "ClinicSettings" (
  "id" INTEGER NOT NULL DEFAULT 1, "clinicName" TEXT NOT NULL DEFAULT 'عيادة الشفاء', "tagline" TEXT NOT NULL DEFAULT 'رعاية متكاملة لابتسامتك',
  "phone" TEXT NOT NULL DEFAULT '', "address" TEXT NOT NULL DEFAULT '', "mapUrl" TEXT NOT NULL DEFAULT '', "logoUrl" TEXT NOT NULL DEFAULT '',
  "timezone" TEXT NOT NULL DEFAULT 'Asia/Damascus', "currency" TEXT NOT NULL DEFAULT 'USD', "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ClinicSettings_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WorkingHour" (
  "id" SERIAL NOT NULL, "weekday" INTEGER NOT NULL, "isOpen" BOOLEAN NOT NULL DEFAULT true,
  "startTime" TEXT NOT NULL DEFAULT '09:00', "endTime" TEXT NOT NULL DEFAULT '17:00', "breakFrom" TEXT, "breakTo" TEXT,
  CONSTRAINT "WorkingHour_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkingHour_weekday_key" ON "WorkingHour"("weekday");
CREATE TABLE "Holiday" ("id" SERIAL NOT NULL, "date" TIMESTAMP(3) NOT NULL, "title" TEXT NOT NULL DEFAULT 'عطلة', CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "Holiday_date_key" ON "Holiday"("date");
CREATE TABLE "AuditLog" (
  "id" SERIAL NOT NULL, "userId" INTEGER, "action" TEXT NOT NULL, "entity" TEXT NOT NULL, "entityId" TEXT,
  "details" TEXT, "ipAddress" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE TABLE "Notification" (
  "id" SERIAL NOT NULL, "title" TEXT NOT NULL, "body" TEXT NOT NULL, "type" TEXT NOT NULL DEFAULT 'info',
  "read" BOOLEAN NOT NULL DEFAULT false, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "Slot" ADD CONSTRAINT "Slot_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "Slot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "_DoctorToService" ADD CONSTRAINT "_DoctorToService_A_fkey" FOREIGN KEY ("A") REFERENCES "Doctor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_DoctorToService" ADD CONSTRAINT "_DoctorToService_B_fkey" FOREIGN KEY ("B") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "BookingSession" (
  "id" SERIAL NOT NULL, "sessionKey" TEXT NOT NULL, "payload" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BookingSession_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BookingSession_sessionKey_key" ON "BookingSession"("sessionKey");
CREATE INDEX "BookingSession_expiresAt_idx" ON "BookingSession"("expiresAt");
