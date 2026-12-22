-- A descrição em "vehicle" continua disponível para o histórico e as propostas.
-- Não inferir marca, modelo ou ano de textos livres em registros antigos.
ALTER TABLE "CrmDeal"
  ADD COLUMN "brand" TEXT,
  ADD COLUMN "model" TEXT,
  ADD COLUMN "year" INTEGER,
  ADD CONSTRAINT "CrmDeal_vehicle_fields_check" CHECK (
    num_nonnulls("brand", "model", "year") IN (0, 3)
  );
