import { Prisma } from '@tpc/db'
import type {
  CrmOverview,
  OpenStage,
  OverviewPeriod,
  TodayVisit,
  Totals,
  Worklist,
  WorkPage,
} from '@tpc/lib/business'

type Db = Prisma.TransactionClient
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' })
const zeros = (): Totals => ({ leads: 0, quotes: 0, won: 0, amount: 0 })

// Deslocamento de datas civis, sem depender do fuso do servidor.
function shift(day: string, delta: number) {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + delta)
  return date.toISOString().slice(0, 10)
}

async function commercial(db: Db, today: string, period: OverviewPeriod) {
  const length = period === 'month' ? Number(today.slice(-2)) : period === '7d' ? 7 : 30
  const start = shift(today, 1 - length)
  const previous = shift(start, -length)
  // Prisma grava DateTime em UTC sem fuso. Converta os limites, preservando os índices.
  const boundary = (date: string) =>
    Prisma.sql`(${date}::date::timestamp AT TIME ZONE 'America/Sao_Paulo' AT TIME ZONE 'UTC')`
  const since = boundary(previous),
    until = boundary(shift(today, 1))
  const rows = await db.$queryRaw<(Totals & { day: string })[]>(Prisma.sql`
    WITH activity AS (
      SELECT "createdAt" AS at, 1 AS leads, 0 AS quotes, 0 AS won, 0 AS amount
      FROM "Lead" WHERE "createdAt" >= ${since} AND "createdAt" < ${until}
      UNION ALL
      SELECT "createdAt", 0, 1, 0, 0 FROM "CrmQuote"
      WHERE revision = 1 AND "createdAt" >= ${since} AND "createdAt" < ${until}
      UNION ALL
      SELECT e."createdAt", 0, 0, 1, q."priceCents" - q."discountCents"
      FROM "CrmEvent" e
      JOIN "CrmDeal" d ON d.id = e."dealId" AND d.stage = 'WON'
      JOIN LATERAL (
        SELECT "priceCents", "discountCents" FROM "CrmQuote"
        WHERE "dealId" = e."dealId" AND "createdAt" <= e."createdAt" ORDER BY revision DESC LIMIT 1
      ) q ON true
      WHERE e.action = 'won' AND e."createdAt" >= ${since} AND e."createdAt" < ${until}
        AND NOT EXISTS (SELECT 1 FROM "CrmEvent" later WHERE later."dealId" = e."dealId" AND later.action = 'won' AND later.version > e.version)
    )
    SELECT to_char(at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS day,
           sum(leads)::int AS leads, sum(quotes)::int AS quotes, sum(won)::int AS won,
           sum(amount)::float8 AS amount
    FROM activity GROUP BY 1
  `)
  const days = new Map(rows.map(({ day, ...totals }) => [day, totals]))
  return Array.from({ length }, (_, i) => {
    const day = shift(start, i),
      previousDay = shift(previous, i)
    return {
      day,
      previousDay,
      current: days.get(day) ?? zeros(),
      previous: days.get(previousDay) ?? zeros(),
    }
  })
}

// A contagem e a lista usam a mesma classificação, inclusive em novas versões do orçamento.
function openDeals() {
  return Prisma.sql`
    SELECT d.id, d.stage, d."updatedAt",
      CASE
        WHEN d.stage = 'EVALUATE' THEN 'evaluate'
        WHEN d.stage IN ('SENT','NEGOTIATE') AND q.state = 'SENT' AND (q."validUntil" IS NULL OR q."validUntil" >= to_char(statement_timestamp() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) THEN 'follow'
        WHEN d.stage IN ('SENT','NEGOTIATE') THEN 'prepare'
        WHEN d.stage = 'QUOTE' THEN CASE
          WHEN q.state = 'REVIEW' OR (q."validUntil" IS NOT NULL AND q."validUntil" < to_char(statement_timestamp() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')) THEN 'prepare'
          WHEN q.approval = 'PENDING' THEN 'approval'
          WHEN q.approval IS NULL OR q.approval = 'REJECTED' THEN 'prepare'
          ELSE 'send' END
      END AS task
    FROM "CrmDeal" d
    LEFT JOIN LATERAL (
      SELECT approval, state, "validUntil" FROM "CrmQuote" WHERE "dealId" = d.id
      ORDER BY revision DESC LIMIT 1
    ) q ON true
    WHERE d.stage NOT IN ('WON', 'LOST')`
}

export async function workPage(db: Db, task: Worklist, offset: number): Promise<WorkPage> {
  const limit = 15
  const items = await db.$queryRaw<WorkPage['items']>(Prisma.sql`
    WITH work AS (${openDeals()})
    SELECT d.id, d.client, d.vehicle, d.service, coalesce(u.name, 'Sem responsável') AS assignee
    FROM work w JOIN "CrmDeal" d ON d.id = w.id LEFT JOIN "User" u ON u.id = d."assigneeId"
    WHERE w.task = ${task}
    ORDER BY w."updatedAt", w.id LIMIT ${limit + 1} OFFSET ${offset}
  `)
  return { items: items.slice(0, limit), next: items.length > limit ? offset + limit : null }
}

async function workshop(db: Db, today: string): Promise<CrmOverview['workshop']> {
  const [mode, appointments] = await Promise.all([
    db.crmDay.findUnique({ where: { day: today }, select: { priority: true } }),
    db.crmAppointment.findMany({
      where: { day: today, status: { not: 'CANCELLED' }, deal: { modality: 'WORKSHOP' } },
      select: {
        dealId: true,
        status: true,
        time: true,
        arrivedAt: true,
        priorityReason: true,
        startedAt: true,
        completedAt: true,
        deal: { select: { client: true, vehicle: true } },
      },
      orderBy: [{ arrivedAt: 'asc' }, { dealId: 'asc' }],
    }),
  ])
  const priority = mode?.priority ?? false
  const groups: Record<TodayVisit['status'], TodayVisit[]> = {
    queue: [],
    expected: [],
    pending: [],
    active: [],
    done: [],
  }
  for (const a of appointments) {
    const status = a.completedAt
      ? 'done'
      : a.startedAt
        ? 'active'
        : a.arrivedAt
          ? 'queue'
          : a.status === 'PENDING' ? 'pending' : 'expected'
    groups[status].push({
      ...a.deal,
      id: a.dealId,
      status,
      time: a.time,
      arrivedAt: a.arrivedAt?.toISOString() ?? null,
      priority: !!a.priorityReason,
    })
  }
  if (priority) groups.queue.sort((a, b) => Number(b.priority) - Number(a.priority))
  groups.expected.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  groups.pending.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))
  const { queue, active, expected, pending, done } = groups
  return {
    priority,
    counts: {
      queue: queue.length,
      active: active.length,
      expected: expected.length,
      pending: pending.length,
      done: done.length,
    },
    visits: [...queue, ...active, ...expected, ...pending, ...done].slice(0, 5),
  }
}

export async function crmOverview(
  db: Db,
  period: OverviewPeriod,
  now = new Date(),
): Promise<CrmOverview> {
  const today = calendar.format(now)
  const [series, groups, leads, schedule] = await Promise.all([
    commercial(db, today, period),
    db.$queryRaw<{ stage: OpenStage; task: Worklist | null; n: number }[]>(Prisma.sql`
      WITH work AS (${openDeals()})
      SELECT stage, task, count(*)::int AS n FROM work GROUP BY stage, task
    `),
    db.lead.count({ where: { status: 'NEW' } }),
    workshop(db, today),
  ])
  const stages = { QUALIFY: 0, EVALUATE: 0, QUOTE: 0, SENT: 0, NEGOTIATE: 0 }
  const pending = { leads, approval: 0, prepare: 0, send: 0, evaluate: 0, follow: 0 }
  for (const { stage, task, n } of groups) {
    stages[stage] += n
    if (task) pending[task] += n
  }
  return {
    period,
    updatedAt: now.toISOString(),
    today,
    series,
    stages,
    pending,
    workshop: schedule,
  }
}
