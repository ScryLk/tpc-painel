import { Prisma, type CrmStage } from '@tpc/db'
import { z } from 'zod'
import { crmViewCriteriaBase, chronologicalView, validateCrmRange } from '@tpc/lib/business'
import { conversationJoin } from './crm-conversations.js'

const pageSize = 12
const stages = ['QUALIFY', 'EVALUATE', 'QUOTE', 'SENT', 'NEGOTIATE', 'WON', 'LOST'] as const

export const boardQuery = crmViewCriteriaBase.extend({
  cursorDue: z.string().datetime().optional(),
  stage: z.enum(stages).optional(),
  cursor: z.number().int().positive().max(2147483647).optional(),
}).strict().superRefine((value, ctx) => {
  const ordered = chronologicalView(value.queue, value.order)
  const valid = ordered
    ? !value.stage && Boolean(value.cursor) === Boolean(value.cursorDue)
    : !value.cursorDue && Boolean(value.stage) === Boolean(value.cursor)
  if (!valid) ctx.addIssue({ code: 'custom', message: 'Cursor incompatível com a fila.' })
  validateCrmRange(value, ctx)
})

type BoardQuery = z.infer<typeof boardQuery>

function searchCondition(query: string, exact: number | null) {
  if (!query) return Prisma.sql`true`
  if (/^#?TPC[- ]*\d+$/i.test(query)) {
    return Prisma.sql`d.number = ${exact}`
  }

  const plate = query.replace(/[^a-z0-9]/gi, '').toUpperCase()
  if (/^[A-Z]{3}(?:[0-9]{4}|[0-9][A-Z][0-9]{2})$/.test(plate)) {
    return Prisma.sql`upper(regexp_replace(coalesce(d.plate, ''), '[^a-zA-Z0-9]', '', 'g')) = ${plate}`
  }
  const normalized = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
  const digits = query.replace(/\D/g, '')
  const phoneDigits = /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits
  const terms = [
    Prisma.sql`strpos(translate(lower(concat_ws(' ', d.client, d.vehicle, d.service, d.email)),
      'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), ${normalized}) > 0`,
  ]
  if (exact !== null) terms.push(Prisma.sql`d.number = ${exact}`)
  if (digits.length >= 3 && /^[+\d().\s-]+$/.test(query)) {
    terms.push(
      Prisma.sql`strpos(regexp_replace(coalesce(d.phone, ''), '[^0-9]', '', 'g'), ${phoneDigits}) > 0`,
    )
  }
  if (plate.length >= 3 && /^[a-z0-9-]+$/i.test(query)) {
    terms.push(
      Prisma.sql`strpos(upper(regexp_replace(coalesce(d.plate, ''), '[^a-zA-Z0-9]', '', 'g')), ${plate}) > 0`,
    )
  }
  return Prisma.sql`(${Prisma.join(terms, ' OR ')})`
}

type StagePage = {
  stage: CrmStage
  total: number
  amount: number
  ids: string[]
  numbers: number[]
  positions: number[]
  dates: (string | null)[]
}

// A mesma consulta define os resultados e os totais de todas as etapas.
export async function boardPage(db: Prisma.TransactionClient, input: BoardQuery, actor: string) {
  const parsed = /^#?(?:TPC[- ]*)?(\d+)$/i.exec(input.query)
  const numeric = parsed ? Number(parsed[1]) : null
  const exact = numeric && numeric <= 2147483647 ? numeric : null
  const conditions = [searchCondition(input.query, exact)]
  const conversationQueue = input.queue === 'reply' || input.queue === 'waiting'
  if (input.filter === 'mine') conditions.push(Prisma.sql`d."assigneeId" = ${actor}`)
  if (input.filter === 'unassigned') {
    conditions.push(Prisma.sql`d."assigneeId" IS NULL AND ${conversationQueue ? Prisma.sql`true` : ['ready', 'file-pending'].includes(input.queue) ? Prisma.sql`d.stage <> 'LOST'` : Prisma.sql`d.stage NOT IN ('WON','LOST')`}`)
  }
  const day = Prisma.sql`to_char(statement_timestamp() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')`
  const expired = Prisma.sql`(q.state IN ('DRAFT','SENT') AND q."validUntil" IS NOT NULL AND q."validUntil" < ${day})`
  const released = Prisma.sql`((q.approval = 'STANDARD' AND q."discountCents" = 0 AND NOT q.special)
    OR (q.approval IN ('DIRECT','REPORTED') AND q."decisionById" IS NOT NULL AND q."decidedAt" IS NOT NULL))`
  const approvalCase = Prisma.sql`CASE
    WHEN q.approval = 'PENDING' THEN 'pending'
    WHEN q.approval = 'REJECTED' THEN 'rejected'
    WHEN q.approval = 'STANDARD' AND ${released} THEN 'standard'
    WHEN ${released} THEN 'released'
    WHEN q.id IS NOT NULL THEN 'review' END`
  if (input.filter === 'approval') {
    conditions.push(Prisma.sql`d.stage = 'QUOTE' AND q.approval = 'PENDING' AND q.state = 'DRAFT' AND NOT ${expired}`)
  }
  if (input.approvalStatus !== 'all') conditions.push(Prisma.sql`(${approvalCase}) = ${input.approvalStatus}`)
  if (input.quoteStatus === 'none') conditions.push(Prisma.sql`q.id IS NULL`)
  else if (input.quoteStatus === 'no-expiry') conditions.push(Prisma.sql`q.id IS NOT NULL AND q."validUntil" IS NULL`)
  else if (input.quoteStatus === 'expiring') conditions.push(Prisma.sql`q.state IN ('DRAFT','SENT') AND q."validUntil" BETWEEN ${day} AND to_char((statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date + 2, 'YYYY-MM-DD')`)
  else if (input.quoteStatus !== 'all') conditions.push(Prisma.sql`(CASE WHEN ${expired} THEN 'EXPIRED' ELSE q.state::text END) = ${input.quoteStatus}`)
  if (input.minCents !== undefined) conditions.push(Prisma.sql`q."priceCents" - q."discountCents" >= ${input.minCents}`)
  if (input.maxCents !== undefined) conditions.push(Prisma.sql`q."priceCents" - q."discountCents" <= ${input.maxCents}`)
  if (input.lossReason !== 'all') conditions.push(Prisma.sql`d.stage = 'LOST' AND coalesce((
    SELECT e."lossReason"::text FROM "CrmEvent" e WHERE e."dealId" = d.id AND e.action = 'lost' ORDER BY e.version DESC LIMIT 1
  ), 'LEGACY') = ${input.lossReason}`)
  if (input.modality !== 'all') conditions.push(Prisma.sql`d.modality = ${input.modality}::"CrmModality"`)
  if (input.fileStatus !== 'all') conditions.push(Prisma.sql`d.modality = 'FILE' AND d."fileStatus" = ${input.fileStatus}::"CrmFileStatus"`)
  const ready = input.queue === 'ready'
  const chronological = chronologicalView(input.queue, input.order)
  if (ready) conditions.push(Prisma.sql`d.stage = 'WON' AND d.modality = 'WORKSHOP' AND d."bookingInterest" AND q.state = 'ACCEPTED' AND q."acceptedAt" IS NOT NULL AND ${released}
    AND NOT EXISTS (SELECT 1 FROM "CrmAppointment" a WHERE a."dealId" = d.id AND a.status <> 'CANCELLED')`)
  else if (input.queue === 'reply') conditions.push(Prisma.sql`conversation.status = 'REPLY'`)
  else if (input.queue === 'waiting') {
    conditions.push(Prisma.sql`conversation.status = 'WAITING' AND conversation.since <= (statement_timestamp() AT TIME ZONE 'UTC') - (${input.waitHours} * interval '1 hour')`)
  }
  else if (input.queue === 'file-pending') conditions.push(Prisma.sql`d.stage <> 'LOST' AND d.modality = 'FILE' AND d."fileStatus" = 'WAITING_FILE'`)
  else if (input.queue !== 'all') conditions.push(Prisma.sql`d.stage NOT IN ('WON','LOST')`)
  const now = Prisma.sql`(statement_timestamp() AT TIME ZONE 'UTC')`
  const tomorrow = Prisma.sql`(((statement_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date + 1)::timestamp
    AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')`
  if (input.queue === 'overdue') conditions.push(Prisma.sql`t."dueAt" < ${now}`)
  if (input.queue === 'today')
    conditions.push(Prisma.sql`t."dueAt" >= ${now} AND t."dueAt" < ${tomorrow}`)
  if (input.queue === 'future') conditions.push(Prisma.sql`t."dueAt" >= ${tomorrow}`)
  if (input.queue === 'missing')
    conditions.push(Prisma.sql`t.id IS NULL AND NOT EXISTS (
    SELECT 1 FROM "CrmAppointment" a WHERE a."dealId" = d.id AND a.status <> 'CANCELLED' AND a."completedAt" IS NULL
  )`)

  const { cursor, stage, cursorDue } = input
  const dueCursor = cursorDue ? new Date(cursorDue) : null
  const further = chronological
    ? Prisma.sql`("dueAt" > ${dueCursor} OR ("dueAt" = ${dueCursor} AND number < ${cursor}))`
    : Prisma.sql`number < ${cursor}`
  const after =
    cursor === undefined
      ? Prisma.sql`true`
      : cursor === exact
        ? Prisma.sql`number <> ${exact}`
        : Prisma.sql`${further} AND number IS DISTINCT FROM ${exact}`
  const limit = chronological ? 30 : pageSize
  const partition = chronological ? Prisma.empty : Prisma.sql`PARTITION BY stage`
  const order = chronological
    ? Prisma.sql`(number IS NOT DISTINCT FROM ${exact}) DESC, "dueAt" ASC, number DESC`
    : Prisma.sql`(number IS NOT DISTINCT FROM ${exact}) DESC, number DESC`
  const dateKey = ready ? Prisma.sql`q."acceptedAt"` : conversationQueue ? Prisma.sql`conversation.since` : input.order === 'deadline' ? Prisma.sql`coalesce(t."dueAt", TIMESTAMP '9999-12-31 23:59:59.999')` : Prisma.sql`t."dueAt"`
  const rows = await db.$queryRaw<StagePage[]>(Prisma.sql`
    WITH matches AS (
      SELECT d.id, d.number, d.stage, ${dateKey} AS "dueAt", CASE
        WHEN d.stage <> 'LOST' AND q.state IN ('DRAFT','SENT','ACCEPTED') AND q.approval <> 'REJECTED' AND NOT ${expired}
        THEN q."priceCents" - q."discountCents" ELSE 0 END AS amount
      FROM "CrmDeal" d
      LEFT JOIN "CrmTask" t ON t."dealId" = d.id AND t.status = 'OPEN'
      LEFT JOIN LATERAL (SELECT id, approval, state, "validUntil", "discountCents", "priceCents", special, "decisionById", "decidedAt", "acceptedAt"
        FROM "CrmQuote" WHERE "dealId" = d.id ORDER BY revision DESC LIMIT 1) q ON true
      ${conversationQueue ? conversationJoin() : Prisma.empty}
      WHERE ${Prisma.join(conditions, ' AND ')}
    ), counts AS (
      SELECT stage, count(*)::int AS total, sum(amount)::float8 AS amount FROM matches GROUP BY stage
    ), page AS (
      SELECT id, number, stage, "dueAt",
        (row_number() OVER (${partition} ORDER BY ${order}))::int AS position
      FROM matches
      WHERE ${after} AND ${stage ? Prisma.sql`stage = ${stage}::"CrmStage"` : Prisma.sql`true`}
    )
    SELECT c.stage, c.total, c.amount,
      coalesce(array_agg(p.id ORDER BY p.position) FILTER (WHERE p.id IS NOT NULL), ARRAY[]::text[]) AS ids,
      coalesce(array_agg(p.number ORDER BY p.position) FILTER (WHERE p.id IS NOT NULL), ARRAY[]::integer[]) AS numbers,
      coalesce(array_agg(p.position ORDER BY p.position) FILTER (WHERE p.id IS NOT NULL), ARRAY[]::integer[]) AS positions,
      coalesce(array_agg(to_char(p."dueAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') ORDER BY p.position)
        FILTER (WHERE p.id IS NOT NULL), ARRAY[]::text[]) AS dates
    FROM counts c LEFT JOIN page p ON p.stage = c.stage AND p.position <= ${limit + 1}
    GROUP BY c.stage, c.total, c.amount
  `)

  const counts = {} as Record<CrmStage, number>
  const amounts = {} as Record<CrmStage, number>
  const next = {} as Record<CrmStage, number | null>
  for (const stage of stages) {
    counts[stage] = 0
    amounts[stage] = 0
    next[stage] = null
  }
  const ids: string[] = []
  let exactId: string | null = null
  let nextQueue: { number: number; dueAt: string } | null = null
  const ordered: { id: string; number: number; position: number; dueAt: string | null }[] = []
  for (const row of rows) {
    counts[row.stage] = row.total
    amounts[row.stage] = row.amount
    if (chronological) {
      row.ids.forEach((id, i) =>
        ordered.push({
          id,
          number: row.numbers[i]!,
          position: row.positions[i]!,
          dueAt: row.dates[i] ?? null,
        }),
      )
    } else {
      ids.push(...row.ids.slice(0, pageSize))
      next[row.stage] = row.ids.length > pageSize ? row.numbers[pageSize - 1]! : null
    }
    if (exact !== null) {
      const index = row.numbers.indexOf(exact)
      if (index >= 0) exactId = row.ids[index]!
    }
  }
  if (chronological) {
    ordered.sort((a, b) => a.position - b.position)
    ids.push(...ordered.slice(0, limit).map((row) => row.id))
    const last = ordered[limit - 1]
    if (ordered.length > limit && last?.dueAt)
      nextQueue = { number: last.number, dueAt: last.dueAt }
  }
  return { ids, counts, amounts, next, exactId, nextQueue }
}
