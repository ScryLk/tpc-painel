-- CreateEnum
CREATE TYPE "RecordOrigin" AS ENUM ('CUSTOMER', 'TPC_STAFF');

-- CreateEnum
CREATE TYPE "ValidationStatus" AS ENUM ('CUSTOMER_DECLARED', 'PENDING_REVIEW', 'VALIDATED_BY_TPC', 'NEEDS_REVISION');

-- CreateEnum
CREATE TYPE "PhotoCategory" AS ENUM ('MAIN', 'FRONT', 'REAR', 'SIDE', 'ENGINE', 'INTERIOR', 'BEFORE_TUNE', 'AFTER_TUNE', 'OTHER');

-- CreateEnum
CREATE TYPE "DocumentCategory" AS ENUM ('VEHICLE_DOC', 'PART_INVOICE', 'MAINTENANCE_RECEIPT', 'TECHNICAL_REPORT', 'DYNO_REPORT', 'CERTIFICATE', 'WARRANTY_TERM', 'DIAGNOSTIC_REPORT', 'SERVICE_ORDER', 'OTHER');

-- CreateEnum
CREATE TYPE "ModificationCategory" AS ENUM ('INTAKE', 'EXHAUST', 'FORCED_INDUCTION', 'FUEL_SYSTEM', 'IGNITION', 'DRIVETRAIN_CHASSIS');

-- CreateEnum
CREATE TYPE "ModificationStatus" AS ENUM ('STOCK', 'PLANNED', 'INSTALLED', 'REMOVED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('OIL_CHANGE', 'FILTERS', 'SPARK_PLUGS', 'COILS', 'TIMING_BELT', 'COOLING', 'BRAKES', 'TRANSMISSION', 'INJECTION', 'GENERAL_INSPECTION', 'DIAGNOSTIC', 'OTHER');

-- CreateEnum
CREATE TYPE "HealthAnswer" AS ENUM ('YES', 'NO', 'UNKNOWN', 'NOT_APPLICABLE');

-- CreateEnum
CREATE TYPE "PerformanceSource" AS ENUM ('CUSTOMER_DECLARED', 'FACTORY_SPEC', 'ESTIMATE', 'MEASURED', 'TPC_OFFICIAL');

-- CreateEnum
CREATE TYPE "PowerUnit" AS ENUM ('CV', 'WHP', 'HP');

-- CreateEnum
CREATE TYPE "TorqueUnit" AS ENUM ('KGFM', 'NM');

-- CreateEnum
CREATE TYPE "MeasurementMethod" AS ENUM ('CHASSIS_DYNO', 'HUB_DYNO', 'ROAD_LOG', 'MANUFACTURER', 'ESTIMATE', 'OTHER');

-- AlterTable
ALTER TABLE "Car" ADD COLUMN     "mileage" INTEGER,
ADD COLUMN     "mileageUpdatedAt" TIMESTAMP(3),
ADD COLUMN     "nickname" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "trim" TEXT;

-- CreateTable
CREATE TABLE "CarTechnicalProfile" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "engineVersion" TEXT,
    "engineCode" TEXT,
    "displacement" TEXT,
    "cylinders" INTEGER,
    "fuelType" TEXT,
    "aspiration" TEXT,
    "stockPowerHp" INTEGER,
    "stockTorqueKgfm" DOUBLE PRECISION,
    "engineNotes" TEXT,
    "transmissionType" TEXT,
    "transmissionCode" TEXT,
    "gears" INTEGER,
    "drivetrain" TEXT,
    "ecuModel" TEXT,
    "tcuModel" TEXT,
    "hardwareId" TEXT,
    "softwareId" TEXT,
    "remapHistory" TEXT,
    "readingHardware" TEXT,
    "readMode" TEXT,
    "electronicsNotes" TEXT,
    "vin" TEXT,
    "manufactureYear" INTEGER,
    "modelYear" INTEGER,
    "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'CUSTOMER_DECLARED',
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3),
    "validationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarTechnicalProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarPhoto" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "category" "PhotoCategory" NOT NULL DEFAULT 'OTHER',
    "caption" TEXT,
    "isCover" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "storageKey" TEXT NOT NULL,
    "thumbStorageKey" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "sha256" TEXT NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CarPhoto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarDocument" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "DocumentCategory" NOT NULL DEFAULT 'OTHER',
    "description" TEXT,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "origin" "RecordOrigin" NOT NULL DEFAULT 'CUSTOMER',
    "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'CUSTOMER_DECLARED',
    "uploadedById" TEXT NOT NULL,
    "modificationId" TEXT,
    "maintenanceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CarDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarModification" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "category" "ModificationCategory" NOT NULL,
    "component" TEXT NOT NULL,
    "brand" TEXT,
    "model" TEXT,
    "description" TEXT,
    "status" "ModificationStatus" NOT NULL DEFAULT 'INSTALLED',
    "installedAt" TIMESTAMP(3),
    "removedAt" TIMESTAMP(3),
    "installedMileage" INTEGER,
    "installer" TEXT,
    "notes" TEXT,
    "origin" "RecordOrigin" NOT NULL DEFAULT 'CUSTOMER',
    "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'CUSTOMER_DECLARED',
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3),
    "validationNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CarModification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarGoals" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "objectives" TEXT[],
    "predominantUsage" TEXT,
    "targetHp" INTEGER,
    "targetTorqueKgfm" DOUBLE PRECISION,
    "budgetRange" TEXT,
    "targetStage" TEXT,
    "timeline" TEXT,
    "projectDescription" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarGoals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarHealthAssessment" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "assessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "origin" "RecordOrigin" NOT NULL DEFAULT 'CUSTOMER',
    "assessedById" TEXT,
    "warningLights" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "misfireOrStumble" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "powerLoss" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "abnormalSmoke" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "fluidLeaks" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "overheating" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "fuelConsumptionIssue" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "recentDiagnosticCodes" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "maintenanceUpToDate" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "knownMechanicalIssue" "HealthAnswer" NOT NULL DEFAULT 'UNKNOWN',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CarHealthAssessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarMaintenance" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "type" "MaintenanceType" NOT NULL,
    "performedAt" TIMESTAMP(3) NOT NULL,
    "mileage" INTEGER,
    "description" TEXT NOT NULL,
    "workshop" TEXT,
    "costCents" INTEGER,
    "nextDueDate" TIMESTAMP(3),
    "nextDueMileage" INTEGER,
    "notes" TEXT,
    "origin" "RecordOrigin" NOT NULL DEFAULT 'CUSTOMER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CarMaintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarPerformanceRecord" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "measuredAt" TIMESTAMP(3) NOT NULL,
    "label" TEXT,
    "powerValue" DOUBLE PRECISION NOT NULL,
    "powerUnit" "PowerUnit" NOT NULL DEFAULT 'CV',
    "torqueValue" DOUBLE PRECISION,
    "torqueUnit" "TorqueUnit" NOT NULL DEFAULT 'KGFM',
    "method" "MeasurementMethod" NOT NULL DEFAULT 'CHASSIS_DYNO',
    "fuel" TEXT,
    "configSummary" TEXT,
    "stageAtMeasurement" TEXT,
    "measuredBy" TEXT,
    "notes" TEXT,
    "source" "PerformanceSource" NOT NULL DEFAULT 'CUSTOMER_DECLARED',
    "validationStatus" "ValidationStatus" NOT NULL DEFAULT 'CUSTOMER_DECLARED',
    "validatedById" TEXT,
    "validatedAt" TIMESTAMP(3),
    "documentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "CarPerformanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CarAuditEvent" (
    "id" TEXT NOT NULL,
    "carId" TEXT NOT NULL,
    "actorUserId" TEXT,
    "origin" "RecordOrigin" NOT NULL DEFAULT 'CUSTOMER',
    "category" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CarAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CarTechnicalProfile_carId_key" ON "CarTechnicalProfile"("carId");

-- CreateIndex
CREATE INDEX "CarPhoto_carId_deletedAt_sortOrder_idx" ON "CarPhoto"("carId", "deletedAt", "sortOrder");

-- CreateIndex
CREATE INDEX "CarPhoto_carId_isCover_idx" ON "CarPhoto"("carId", "isCover");

-- CreateIndex
CREATE INDEX "CarDocument_carId_deletedAt_createdAt_idx" ON "CarDocument"("carId", "deletedAt", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "CarDocument_carId_category_idx" ON "CarDocument"("carId", "category");

-- CreateIndex
CREATE INDEX "CarModification_carId_deletedAt_category_idx" ON "CarModification"("carId", "deletedAt", "category");

-- CreateIndex
CREATE UNIQUE INDEX "CarGoals_carId_key" ON "CarGoals"("carId");

-- CreateIndex
CREATE INDEX "CarHealthAssessment_carId_assessedAt_idx" ON "CarHealthAssessment"("carId", "assessedAt" DESC);

-- CreateIndex
CREATE INDEX "CarMaintenance_carId_deletedAt_performedAt_idx" ON "CarMaintenance"("carId", "deletedAt", "performedAt" DESC);

-- CreateIndex
CREATE INDEX "CarPerformanceRecord_carId_deletedAt_measuredAt_idx" ON "CarPerformanceRecord"("carId", "deletedAt", "measuredAt" DESC);

-- CreateIndex
CREATE INDEX "CarAuditEvent_carId_createdAt_idx" ON "CarAuditEvent"("carId", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "CarTechnicalProfile" ADD CONSTRAINT "CarTechnicalProfile_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPhoto" ADD CONSTRAINT "CarPhoto_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarDocument" ADD CONSTRAINT "CarDocument_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarDocument" ADD CONSTRAINT "CarDocument_modificationId_fkey" FOREIGN KEY ("modificationId") REFERENCES "CarModification"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarDocument" ADD CONSTRAINT "CarDocument_maintenanceId_fkey" FOREIGN KEY ("maintenanceId") REFERENCES "CarMaintenance"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarModification" ADD CONSTRAINT "CarModification_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarGoals" ADD CONSTRAINT "CarGoals_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarHealthAssessment" ADD CONSTRAINT "CarHealthAssessment_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarMaintenance" ADD CONSTRAINT "CarMaintenance_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPerformanceRecord" ADD CONSTRAINT "CarPerformanceRecord_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarPerformanceRecord" ADD CONSTRAINT "CarPerformanceRecord_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "CarDocument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CarAuditEvent" ADD CONSTRAINT "CarAuditEvent_carId_fkey" FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Garantia de no máximo uma foto de capa ativa por veículo
CREATE UNIQUE INDEX IF NOT EXISTS "CarPhoto_carId_unique_cover_idx" ON "CarPhoto"("carId") WHERE "isCover" = true AND "deletedAt" IS NULL;
