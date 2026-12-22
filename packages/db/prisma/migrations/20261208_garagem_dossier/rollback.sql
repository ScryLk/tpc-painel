-- Rollback manual da migration 20261208_garagem_dossier
-- ATENÇÃO: executa remoção das tabelas e colunas novas da ficha digital do veículo.
-- Não remove dados pré-existentes da tabela "Car".

DROP INDEX IF EXISTS "CarPhoto_carId_unique_cover_idx";

DROP TABLE IF EXISTS "CarAuditEvent";
DROP TABLE IF EXISTS "CarPerformanceRecord";
DROP TABLE IF EXISTS "CarDocument";
DROP TABLE IF EXISTS "CarMaintenance";
DROP TABLE IF EXISTS "CarHealthAssessment";
DROP TABLE IF EXISTS "CarGoals";
DROP TABLE IF EXISTS "CarModification";
DROP TABLE IF EXISTS "CarPhoto";
DROP TABLE IF EXISTS "CarTechnicalProfile";

ALTER TABLE "Car"
  DROP COLUMN IF EXISTS "notes",
  DROP COLUMN IF EXISTS "mileageUpdatedAt",
  DROP COLUMN IF EXISTS "mileage",
  DROP COLUMN IF EXISTS "trim",
  DROP COLUMN IF EXISTS "nickname";

DROP TYPE IF EXISTS "MeasurementMethod";
DROP TYPE IF EXISTS "TorqueUnit";
DROP TYPE IF EXISTS "PowerUnit";
DROP TYPE IF EXISTS "PerformanceSource";
DROP TYPE IF EXISTS "HealthAnswer";
DROP TYPE IF EXISTS "MaintenanceType";
DROP TYPE IF EXISTS "ModificationStatus";
DROP TYPE IF EXISTS "ModificationCategory";
DROP TYPE IF EXISTS "DocumentCategory";
DROP TYPE IF EXISTS "PhotoCategory";
DROP TYPE IF EXISTS "ValidationStatus";
DROP TYPE IF EXISTS "RecordOrigin";
