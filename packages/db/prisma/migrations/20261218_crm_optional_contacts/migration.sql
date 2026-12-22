-- O campo anterior guardava telefone ou e-mail. Reaproveitar a coluna preserva
-- integralmente os valores existentes, inclusive contatos em formatos antigos.
ALTER TABLE "CrmDeal" RENAME COLUMN "contact" TO "phone";
ALTER TABLE "CrmDeal" ALTER COLUMN "phone" DROP NOT NULL, ADD COLUMN "email" TEXT;
UPDATE "CrmDeal" SET "email" = "phone", "phone" = NULL WHERE "phone" LIKE '%@%';
