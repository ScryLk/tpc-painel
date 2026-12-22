-- A agenda e a ficha comercial consultam estes campos também em visitas em aberto.
ALTER TABLE "CrmAppointment"
  ADD COLUMN IF NOT EXISTS "completionNote" TEXT,
  ADD COLUMN IF NOT EXISTS "completionTags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE TABLE IF NOT EXISTS "CrmAgendaMarker" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "day" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "color" TEXT NOT NULL DEFAULT 'red',
  "note" TEXT,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "CrmAgendaMarker_day_createdAt_idx"
  ON "CrmAgendaMarker" ("day", "createdAt");
