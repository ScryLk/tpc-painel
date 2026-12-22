-- Mesma expressão da consulta, inclusive para os contatos anteriores à máscara.
CREATE INDEX "User_crm_phone_idx" ON "User" (regexp_replace(phone, '[^0-9+]', '', 'g'));
CREATE INDEX "CrmDeal_crm_phone_idx" ON "CrmDeal" (regexp_replace(phone, '[^0-9+]', '', 'g'));
