-- Busca exata, sem distinguir maiúsculas e sem regravar os contatos existentes.
CREATE INDEX "User_crm_email_idx" ON "User" (lower(btrim(email)));
CREATE INDEX "CrmDeal_crm_email_idx" ON "CrmDeal" (lower(btrim(email)));
