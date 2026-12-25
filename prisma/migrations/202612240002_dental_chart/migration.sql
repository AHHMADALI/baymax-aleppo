CREATE TABLE "DentalFinding" (
    "id" SERIAL NOT NULL,
    "patientId" INTEGER NOT NULL,
    "toothNumber" INTEGER NOT NULL,
    "condition" TEXT NOT NULL,
    "surface" TEXT NOT NULL DEFAULT 'all',
    "status" TEXT NOT NULL DEFAULT 'observed',
    "notes" TEXT,
    "recordedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DentalFinding_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DentalFinding_patientId_toothNumber_createdAt_idx" ON "DentalFinding"("patientId", "toothNumber", "createdAt");
ALTER TABLE "DentalFinding" ADD CONSTRAINT "DentalFinding_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
