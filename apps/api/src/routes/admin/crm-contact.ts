import { Prisma } from '@tpc/db'

type ContactMatch = {
  phone: string | null
  source: 'CRM' | 'Garagem'
  client: string
  email: string | null
  plate: string | null
  brand: string | null
  model: string | null
  year: number | null
}

const limit = 10

type Customer = {
  client: string
  email: string | null
  phone: string | null
  dealId: string | null
}

type Suggestion = Customer & { hint: string | null }
const eligible = () =>
  Prisma.sql`u.role = 'CUSTOMER' AND u."deletedAt" IS NULL AND NOT u."pendingDeletion"`

// Mesma expressão do índice. Só letras e números entram na consulta por prefixo.
function nameVector(column: Prisma.Sql) {
  return Prisma.sql`to_tsvector('simple', regexp_replace(
    translate(lower(${column}), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'),
    '[^[:alnum:]]+', ' ', 'g'))`
}

export async function searchCustomers(db: Prisma.TransactionClient, name: string) {
  const tokens = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .match(/[\p{L}\p{N}]+/gu)
  if (!tokens || tokens.join('').length < 2) return { matches: [], truncated: false }
  const search = tokens.map((word) => word + ':*').join(' & ')
  const rows = await db.$queryRaw<Suggestion[]>(Prisma.sql`
    WITH candidates AS (
      SELECT u.name AS client, u.email, u.phone, NULL::text AS id, NULL::text AS hint,
             u."updatedAt" AS seen
      FROM "User" u
      WHERE ${eligible()} AND ${nameVector(Prisma.sql`u.name`)} @@ to_tsquery('simple', ${search})
      UNION ALL
      SELECT client, email, phone, id, concat_ws(' · ', vehicle, plate), "createdAt"
      FROM "CrmDeal"
      WHERE ${nameVector(Prisma.sql`client`)} @@ to_tsquery('simple', ${search})
    ), normalized AS (
      SELECT btrim(client) AS client, nullif(lower(btrim(email)), '') AS email,
             nullif(regexp_replace(regexp_replace(phone, '[^0-9+]', '', 'g'),
               '^(55)?([0-9]{10,11})$', '+55\\2'), '') AS phone,
             id, hint, seen
      FROM candidates
    ), profiles AS (
      SELECT DISTINCT ON (lower(client), email, phone,
                          CASE WHEN email IS NULL AND phone IS NULL THEN hint END)
             client, email, phone, seen,
             CASE WHEN email IS NULL AND phone IS NULL THEN id END AS "dealId",
             CASE WHEN email IS NULL AND phone IS NULL THEN hint END AS hint
      FROM normalized
      ORDER BY lower(client), email, phone,
               CASE WHEN email IS NULL AND phone IS NULL THEN hint END, seen DESC, id
    )
    SELECT client, email, phone, "dealId", hint FROM profiles
    ORDER BY lower(client) = lower(${name}) DESC, seen DESC, client, email, phone, hint
    LIMIT ${limit + 1}
  `)
  return { matches: rows.slice(0, limit), truncated: rows.length > limit }
}

type ContactKey = { email: string } | { phone: string } | { customer: Customer }

function phoneFilter(phone: string) {
  const variants = phone.startsWith('+55') ? [phone, phone.slice(1), phone.slice(3)] : [phone]
  return Prisma.sql`regexp_replace(phone, '[^0-9+]', '', 'g') IN (${Prisma.join(variants)})`
}

function contactFilter(key: ContactKey, garage: boolean) {
  if ('email' in key) return Prisma.sql`lower(btrim(email)) = ${key.email}`
  if ('phone' in key) return phoneFilter(key.phone)
  // Um nome igual não basta para vincular veículos. Sem contato, use só a ficha escolhida.
  const { client, email, phone, dealId } = key.customer
  if (!email && !phone) {
    if (garage || !dealId) return Prisma.sql`false`
    return Prisma.sql`id = ${dealId} AND lower(btrim(client)) = lower(${client})
      AND nullif(btrim(email), '') IS NULL AND nullif(btrim(phone), '') IS NULL`
  }
  const name = garage ? Prisma.sql`u.name` : Prisma.sql`client`
  const emailMatch = email
    ? Prisma.sql`lower(btrim(email)) = ${email}`
    : Prisma.sql`nullif(btrim(email), '') IS NULL`
  const phoneMatch = phone ? phoneFilter(phone) : Prisma.sql`nullif(btrim(phone), '') IS NULL`
  return Prisma.sql`lower(btrim(${name})) = lower(${client}) AND ${emailMatch} AND ${phoneMatch}`
}

export async function lookupContact(db: Prisma.TransactionClient, key: ContactKey, offset: number) {
  // A placa faz parte do agrupamento para preservar veículos do mesmo modelo e ano.
  const rows = await db.$queryRaw<ContactMatch[]>(Prisma.sql`
    WITH contacts AS (
      SELECT u.name AS client, u.email, u.phone, c.plate, c.brand, c.model, c.year,
             true AS garage, COALESCE(c."updatedAt", u."updatedAt") AS seen
      FROM "User" u
      LEFT JOIN "Car" c ON c."userId" = u.id AND c."deletedAt" IS NULL
      WHERE ${contactFilter(key, true)} AND ${eligible()}
      UNION ALL
      SELECT client, email, phone, plate, brand, model, year, false, "createdAt"
      FROM "CrmDeal"
      WHERE ${contactFilter(key, false)}
    ), grouped AS (
      SELECT min(client) AS client, lower(btrim(email)) AS email, plate, min(brand) AS brand,
             min(model) AS model, year, max(seen) AS seen,
             (array_agg(phone ORDER BY garage DESC, seen DESC, phone)
               FILTER (WHERE nullif(btrim(phone), '') IS NOT NULL))[1] AS phone,
             CASE WHEN bool_or(garage) THEN 'Garagem' ELSE 'CRM' END AS source
      FROM contacts
      GROUP BY lower(client), lower(btrim(email)), plate, lower(brand), lower(model), year
    )
    SELECT client, email, phone, plate, brand, model, year, source
    FROM grouped g
    WHERE brand IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM grouped v WHERE v.brand IS NOT NULL AND lower(v.client) = lower(g.client)
        AND v.email IS NOT DISTINCT FROM g.email
    )
    ORDER BY seen DESC, client, email, plate, brand, model, year
    LIMIT ${limit + 1} OFFSET ${offset}
  `)
  return {
    matches: rows
      .slice(0, limit)
      .map((row) => ('phone' in key ? { ...row, phone: key.phone } : row)),
    truncated: rows.length > limit,
  }
}
