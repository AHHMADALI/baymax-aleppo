CREATE TABLE "TreatmentPlan" (
  "id" SERIAL NOT NULL,
  "patientId" INTEGER NOT NULL,
  "title" TEXT NOT NULL DEFAULT 'الخطة العلاجية',
  "status" TEXT NOT NULL DEFAULT 'active',
  "notes" TEXT,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TreatmentPlan_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "TreatmentPlanItem" (
  "id" SERIAL NOT NULL,
  "planId" INTEGER NOT NULL,
  "toothNumber" INTEGER NOT NULL,
  "surfaces" TEXT NOT NULL DEFAULT 'all',
  "procedureName" TEXT NOT NULL,
  "price" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "doctorId" INTEGER,
  "sessionsPlanned" INTEGER NOT NULL DEFAULT 1,
  "sessionsCompleted" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'planned',
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TreatmentPlanItem_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ClinicalFile" (
  "id" SERIAL NOT NULL,
  "patientId" INTEGER NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'other',
  "originalName" TEXT NOT NULL,
  "storedName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "uploadedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ClinicalFile_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ClinicalFile_storedName_key" ON "ClinicalFile"("storedName");
CREATE INDEX "TreatmentPlan_patientId_createdAt_idx" ON "TreatmentPlan"("patientId", "createdAt");
CREATE INDEX "TreatmentPlanItem_planId_status_idx" ON "TreatmentPlanItem"("planId", "status");
CREATE INDEX "TreatmentPlanItem_doctorId_idx" ON "TreatmentPlanItem"("doctorId");
CREATE INDEX "ClinicalFile_patientId_createdAt_idx" ON "ClinicalFile"("patientId", "createdAt");
ALTER TABLE "TreatmentPlan" ADD CONSTRAINT "TreatmentPlan_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TreatmentPlanItem" ADD CONSTRAINT "TreatmentPlanItem_planId_fkey" FOREIGN KEY ("planId") REFERENCES "TreatmentPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TreatmentPlanItem" ADD CONSTRAINT "TreatmentPlanItem_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClinicalFile" ADD CONSTRAINT "ClinicalFile_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
