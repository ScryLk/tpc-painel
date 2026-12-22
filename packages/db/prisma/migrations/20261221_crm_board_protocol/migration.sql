-- Número público do atendimento, independente do UUID usado nas relações.
CREATE SEQUENCE "CrmDeal_number_seq" AS integer;
ALTER TABLE "CrmDeal" ADD COLUMN "number" integer;
WITH ordered AS (
  SELECT id, row_number() OVER (ORDER BY "createdAt", id)::integer AS number
  FROM "CrmDeal"
)
UPDATE "CrmDeal" d SET number = ordered.number FROM ordered WHERE d.id = ordered.id;
SELECT setval('"CrmDeal_number_seq"', COALESCE(MAX(number), 1), MAX(number) IS NOT NULL)
FROM "CrmDeal";
ALTER SEQUENCE "CrmDeal_number_seq" OWNED BY "CrmDeal"."number";
ALTER TABLE "CrmDeal" ALTER COLUMN "number" SET DEFAULT nextval('"CrmDeal_number_seq"');
ALTER TABLE "CrmDeal" ALTER COLUMN "number" SET NOT NULL;
CREATE UNIQUE INDEX "CrmDeal_number_key" ON "CrmDeal"("number");
