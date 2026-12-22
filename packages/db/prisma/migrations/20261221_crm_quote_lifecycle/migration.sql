CREATE TYPE "CrmQuoteState" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'SUPERSEDED', 'REVIEW');
CREATE TYPE "CrmLossReason" AS ENUM ('PRICE', 'DEADLINE', 'NO_SLOT', 'COMPETITOR', 'WITHDRAWAL', 'OTHER', 'LEGACY');

ALTER TABLE "CrmQuote"
  ADD COLUMN "state" "CrmQuoteState" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN "validUntil" TEXT,
  ADD COLUMN "sentAt" TIMESTAMP(3),
  ADD COLUMN "acceptedAt" TIMESTAMP(3),
  ADD COLUMN "declinedAt" TIMESTAMP(3),
  ADD COLUMN "declineReason" TEXT,
  ADD COLUMN "supersededAt" TIMESTAMP(3);

ALTER TABLE "CrmEvent"
  ADD COLUMN "lossReason" "CrmLossReason",
  ADD COLUMN "lossDetail" TEXT,
  ADD COLUMN "previousStage" "CrmStage";

-- Aceites e envios antigos só são vinculados se o evento identificar a versão.
WITH versions AS (
  SELECT q.id, d.stage, q.approval, q."discountCents", q.special, q."decisionById", q."decidedAt",
    lead(q."createdAt") OVER (PARTITION BY q."dealId" ORDER BY q.revision) AS replaced_at,
    (SELECT min(e."createdAt") FROM "CrmEvent" e WHERE e."dealId" = q."dealId"
      AND e.action = 'sent' AND e.detail = 'Envio manual registrado · orçamento v' || q.revision) AS sent_at,
    (SELECT min(e."createdAt") FROM "CrmEvent" e WHERE e."dealId" = q."dealId"
      AND e.action = 'won' AND e.detail = 'Aceite do cliente registrado · v' || q.revision) AS accepted_at
  FROM "CrmQuote" q JOIN "CrmDeal" d ON d.id = q."dealId"
), evidence AS (
  SELECT *, (approval = 'STANDARD' AND "discountCents" = 0 AND NOT special)
    OR (approval IN ('DIRECT', 'REPORTED') AND "decisionById" IS NOT NULL AND "decidedAt" IS NOT NULL) AS released
  FROM versions
)
UPDATE "CrmQuote" q SET
  "sentAt" = e.sent_at,
  "acceptedAt" = e.accepted_at,
  "supersededAt" = e.replaced_at,
  "state" = (CASE
    WHEN e.replaced_at IS NOT NULL THEN 'SUPERSEDED'
    WHEN e.stage = 'WON' AND e.accepted_at IS NOT NULL AND e.released THEN 'ACCEPTED'
    WHEN e.stage = 'WON' OR e.accepted_at IS NOT NULL THEN 'REVIEW'
    WHEN e.approval IN ('STANDARD', 'DIRECT', 'REPORTED') AND NOT e.released THEN 'REVIEW'
    WHEN e.stage IN ('SENT', 'NEGOTIATE') AND e.sent_at IS NOT NULL AND e.released THEN 'SENT'
    WHEN e.stage IN ('SENT', 'NEGOTIATE') THEN 'REVIEW'
    WHEN e.stage = 'LOST' AND e.sent_at IS NOT NULL AND e.released THEN 'SENT'
    WHEN e.sent_at IS NOT NULL THEN 'REVIEW'
    ELSE 'DRAFT'
  END)::"CrmQuoteState"
FROM evidence e WHERE q.id = e.id;

UPDATE "CrmEvent" SET "lossReason" = 'LEGACY',
  "lossDetail" = regexp_replace(detail, '^Perda · ', '')
WHERE action = 'lost';
