ALTER TABLE "CrmDeal" ALTER COLUMN "assigneeId" DROP NOT NULL;
CREATE TYPE "CrmTaskStatus" AS ENUM ('OPEN', 'DONE', 'CANCELLED');
CREATE TABLE "CrmTask" (
  "id" text NOT NULL,
  "dealId" text NOT NULL,
  "title" text NOT NULL,
  "dueAt" timestamp(3) NOT NULL,
  "originalDueAt" timestamp(3) NOT NULL,
  "status" "CrmTaskStatus" NOT NULL DEFAULT 'OPEN',
  "revision" integer NOT NULL DEFAULT 1,
  "reminderReadAt" timestamp(3),
  "result" text,
  "closedAt" timestamp(3),
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamp(3) NOT NULL,
  CONSTRAINT "CrmTask_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CrmTask_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "CrmDeal"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "CrmTask_dealId_status_idx" ON "CrmTask"("dealId", "status");
CREATE INDEX "CrmTask_status_dueAt_idx" ON "CrmTask"("status", "dueAt");
CREATE UNIQUE INDEX "CrmTask_one_open_per_deal" ON "CrmTask"("dealId") WHERE status = 'OPEN';
