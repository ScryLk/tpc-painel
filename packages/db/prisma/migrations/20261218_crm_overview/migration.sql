-- Séries comerciais por data de emissão e de aceite.
CREATE INDEX "CrmQuote_revision_createdAt_idx" ON "CrmQuote" ("revision", "createdAt");
CREATE INDEX "CrmEvent_action_createdAt_idx" ON "CrmEvent" ("action", "createdAt");
