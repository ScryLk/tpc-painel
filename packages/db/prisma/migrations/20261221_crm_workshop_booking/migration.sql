CREATE TYPE "CrmModality" AS ENUM ('WORKSHOP', 'FILE');
CREATE TYPE "CrmFileStatus" AS ENUM ('WAITING_FILE', 'RECEIVED', 'ANALYSIS', 'DELIVERED');
CREATE TYPE "CrmReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CANCELLED');

ALTER TABLE "CrmDeal" ADD COLUMN "modality" "CrmModality" NOT NULL DEFAULT 'WORKSHOP',
  ADD COLUMN "fileStatus" "CrmFileStatus", ADD COLUMN "bookingInterest" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "CrmDeal" ADD CONSTRAINT "CrmDeal_modality_file_status" CHECK (
  ("modality" = 'WORKSHOP' AND "fileStatus" IS NULL) OR ("modality" = 'FILE' AND "fileStatus" IS NOT NULL)
);
ALTER TABLE "CrmAppointment" ADD COLUMN "quoteId" TEXT,
  ADD COLUMN "status" "CrmReservationStatus" NOT NULL DEFAULT 'CONFIRMED',
  ADD COLUMN "durationMinutes" INTEGER, ADD COLUMN "cancelledAt" TIMESTAMP(3), ADD COLUMN "cancelReason" TEXT;
ALTER TABLE "CrmAppointment" ADD CONSTRAINT "CrmAppointment_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "CrmQuote"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CrmAppointment" ADD CONSTRAINT "CrmAppointment_duration_check" CHECK ("durationMinutes" IS NULL OR "durationMinutes" BETWEEN 15 AND 720);
CREATE INDEX "CrmDeal_modality_stage_idx" ON "CrmDeal"("modality", "stage");
CREATE INDEX "CrmAppointment_day_status_idx" ON "CrmAppointment"("day", "status");
CREATE INDEX "CrmAppointment_quoteId_idx" ON "CrmAppointment"("quoteId");

-- A agenda antiga já possuía visitas presenciais. Preserve os horários e os
-- atendimentos. Vincule apenas aceites confirmados; duração antiga fica indefinida.
UPDATE "CrmAppointment" a SET "quoteId" = q.id
FROM "CrmDeal" d JOIN LATERAL (
  SELECT id, state, approval, "decisionById", "decidedAt", "discountCents", special FROM "CrmQuote"
  WHERE "dealId" = d.id ORDER BY revision DESC LIMIT 1
) q ON true
WHERE a."dealId" = d.id AND d.stage = 'WON' AND q.state = 'ACCEPTED'
  AND ((q.approval = 'STANDARD' AND q."discountCents" = 0 AND NOT q.special)
  OR (q.approval IN ('DIRECT','REPORTED') AND q."decisionById" IS NOT NULL AND q."decidedAt" IS NOT NULL));

-- Cancelamentos legados removiam a visita. O interesse precisa ser confirmado
-- pela recepção antes de devolver um caso antigo à fila de reserva.
UPDATE "CrmDeal" d SET "bookingInterest" = false
WHERE NOT EXISTS (SELECT 1 FROM "CrmAppointment" a WHERE a."dealId" = d.id)
  AND (SELECT e.action FROM "CrmEvent" e WHERE e."dealId" = d.id AND e.action IN ('cancel','schedule','arrive','won') ORDER BY e.version DESC LIMIT 1) = 'cancel';
