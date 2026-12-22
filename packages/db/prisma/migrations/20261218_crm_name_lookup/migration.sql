-- Busca por prefixos de nome e sobrenome, sem extensões externas.
CREATE INDEX "User_crm_name_idx" ON "User" USING gin (
  to_tsvector('simple', regexp_replace(
    translate(lower(name), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^[:alnum:]]+', ' ', 'g'))
);

CREATE INDEX "CrmDeal_crm_name_idx" ON "CrmDeal" USING gin (
  to_tsvector('simple', regexp_replace(
    translate(lower(client), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^[:alnum:]]+', ' ', 'g'))
);
