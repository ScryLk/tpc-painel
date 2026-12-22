CREATE TYPE "CrmMessageKind" AS ENUM ('INBOUND','HUMAN','AUTOMATIC','NOTE','SYSTEM');
CREATE TYPE "CrmMessageChannel" AS ENUM ('WHATSAPP','EMAIL','PHONE','LANDING','OTHER','INTERNAL');

CREATE TABLE "CrmConversation" (
  "dealId" TEXT PRIMARY KEY REFERENCES "CrmDeal"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "version" INTEGER NOT NULL DEFAULT 0,
  "closedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "CrmMessage" (
  "id" TEXT PRIMARY KEY,
  "number" SERIAL NOT NULL UNIQUE,
  "dealId" TEXT NOT NULL REFERENCES "CrmConversation"("dealId") ON DELETE CASCADE ON UPDATE CASCADE,
  "kind" "CrmMessageKind" NOT NULL,
  "channel" "CrmMessageChannel" NOT NULL,
  "body" TEXT NOT NULL,
  "expectsReply" BOOLEAN NOT NULL DEFAULT false,
  "actorId" TEXT REFERENCES "User"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CrmMessage_internal_kind" CHECK (((kind IN ('NOTE','SYSTEM')) = (channel = 'INTERNAL')) AND (NOT "expectsReply" OR kind = 'HUMAN'))
);
CREATE INDEX "CrmMessage_dealId_createdAt_number_idx" ON "CrmMessage"("dealId", "createdAt", "number");
CREATE INDEX "CrmMessage_dealId_kind_createdAt_number_idx" ON "CrmMessage"("dealId", "kind", "createdAt", "number");

CREATE TABLE "CrmSavedView" (
  "id" TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL,
  "criteria" JSONB NOT NULL,
  "mode" TEXT NOT NULL CHECK ("mode" IN ('kanban','list')),
  "active" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CrmSavedView_userId_name_key" UNIQUE ("userId","name")
);
CREATE INDEX "CrmSavedView_userId_active_idx" ON "CrmSavedView"("userId", "active");
CREATE UNIQUE INDEX "CrmSavedView_one_active_per_user" ON "CrmSavedView"("userId") WHERE "active";
