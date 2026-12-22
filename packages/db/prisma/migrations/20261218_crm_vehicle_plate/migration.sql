ALTER TABLE "CrmDeal"
  ADD COLUMN "plate" TEXT,
  ADD CONSTRAINT "CrmDeal_plate_check" CHECK ("plate" ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$');
