-- CreateEnum
CREATE TYPE "CrmStage" AS ENUM ('QUALIFY', 'EVALUATE', 'QUOTE', 'SENT', 'NEGOTIATE', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "CrmApproval" AS ENUM ('STANDARD', 'PENDING', 'DIRECT', 'REPORTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "CrmDelivery" AS ENUM ('QUEUED', 'SENDING', 'ACCEPTED', 'FAILED', 'UNKNOWN');

-- CreateTable
CREATE TABLE "CrmDeal" (
    "id" TEXT NOT NULL,
    "leadId" TEXT,
    "client" TEXT NOT NULL,
    "vehicle" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "stage" "CrmStage" NOT NULL DEFAULT 'QUALIFY',
    "ownerId" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmDeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmQuote" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL,
    "special" BOOLEAN NOT NULL,
    "approval" "CrmApproval" NOT NULL,
    "decisionById" TEXT,
    "decidedAt" TIMESTAMP(3),
    "justification" TEXT,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmQuote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmAlert" (
    "quoteId" TEXT NOT NULL,
    "state" "CrmDelivery" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttempt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "providerId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmAlert_pkey" PRIMARY KEY ("quoteId")
);

-- CreateTable
CREATE TABLE "CrmEvent" (
    "id" TEXT NOT NULL,
    "dealId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "actorId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CrmAppointment" (
    "dealId" TEXT NOT NULL,
    "technicianId" TEXT,
    "day" TEXT NOT NULL,
    "time" TEXT,
    "priorityReason" TEXT,
    "arrivedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "CrmAppointment_pkey" PRIMARY KEY ("dealId")
);

-- CreateTable
CREATE TABLE "CrmDay" (
    "day" TEXT NOT NULL,
    "priority" BOOLEAN NOT NULL,
    "changedBy" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CrmDay_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "CrmTeam" (
    "revision" SERIAL NOT NULL,
    "thomasId" TEXT,
    "secretaryIds" TEXT[],
    "changedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrmTeam_pkey" PRIMARY KEY ("revision")
);

-- CreateIndex
CREATE UNIQUE INDEX "CrmDeal_leadId_key" ON "CrmDeal"("leadId");

-- CreateIndex
CREATE INDEX "CrmDeal_stage_createdAt_id_idx" ON "CrmDeal"("stage", "createdAt", "id");

-- CreateIndex
CREATE INDEX "CrmDeal_assigneeId_stage_idx" ON "CrmDeal"("assigneeId", "stage");

-- CreateIndex
CREATE UNIQUE INDEX "CrmQuote_dealId_revision_key" ON "CrmQuote"("dealId", "revision");

-- CreateIndex
CREATE INDEX "CrmAlert_state_nextAttempt_idx" ON "CrmAlert"("state", "nextAttempt");

-- CreateIndex
CREATE UNIQUE INDEX "CrmEvent_dealId_version_key" ON "CrmEvent"("dealId", "version");

-- CreateIndex
CREATE INDEX "CrmAppointment_day_arrivedAt_idx" ON "CrmAppointment"("day", "arrivedAt");

-- AddForeignKey
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmQuote" ADD CONSTRAINT "CrmQuote_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "CrmDeal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmQuote" ADD CONSTRAINT "CrmQuote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmQuote" ADD CONSTRAINT "CrmQuote_decisionById_fkey" FOREIGN KEY ("decisionById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmAlert" ADD CONSTRAINT "CrmAlert_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "CrmQuote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmEvent" ADD CONSTRAINT "CrmEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmEvent" ADD CONSTRAINT "CrmEvent_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "CrmDeal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmAppointment" ADD CONSTRAINT "CrmAppointment_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "CrmDeal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CrmAppointment" ADD CONSTRAINT "CrmAppointment_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Integridade mesmo em importações externas ao CRM.
ALTER TABLE "CrmQuote" ADD CONSTRAINT "CrmQuote_price_check" CHECK
  ("discountCents" >= 0 AND "priceCents" > "discountCents");
ALTER TABLE "CrmQuote" ADD CONSTRAINT "CrmQuote_approval_check" CHECK (
  ("approval" = 'STANDARD') = ("discountCents" = 0 AND NOT "special")
  AND ("approval" NOT IN ('DIRECT','REJECTED','REPORTED') OR ("decisionById" IS NOT NULL AND "decidedAt" IS NOT NULL))
  AND ("approval" <> 'REPORTED' OR ("justification" IS NOT NULL AND length(trim("justification")) >= 15))
);
ALTER TABLE "CrmAppointment" ADD CONSTRAINT "CrmAppointment_progress_check" CHECK (
  ("startedAt" IS NULL OR "arrivedAt" IS NOT NULL)
  AND ("completedAt" IS NULL OR "startedAt" IS NOT NULL)
);
CREATE INDEX "CrmDeal_createdAt_id_idx" ON "CrmDeal" ("createdAt", "id");
