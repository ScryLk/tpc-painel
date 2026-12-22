ALTER TABLE "Purchase"
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "requestHash" TEXT;
CREATE UNIQUE INDEX "Purchase_userId_idempotencyKey_key" ON "Purchase" ("userId", "idempotencyKey");
CREATE INDEX "Lead_createdAt_id_idx" ON "Lead" ("createdAt" DESC, "id" DESC);
CREATE INDEX "Solicitacao_carId_createdAt_idx" ON "Solicitacao" ("carId", "createdAt" DESC);
CREATE INDEX "RemapOrder_carId_createdAt_idx" ON "RemapOrder" ("carId", "createdAt" DESC);

CREATE TABLE "EmailOutbox" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT,
  "payload" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "EmailOutbox_createdAt_idx" ON "EmailOutbox" ("createdAt");
