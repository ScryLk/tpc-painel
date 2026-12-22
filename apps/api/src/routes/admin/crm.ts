import { registerSavedViewRoutes } from './crm-views.js'
import { conversationSummaries, registerConversationRoutes } from './crm-conversations.js'
import { bookingDuration, bookingStatus, bookingTime, lockAndCheckBooking, workshopAvailability } from './crm-agenda.js'
import { taskSchedule, taskDueAt, createTask, describeTask, dueReminderWhere } from './crm-tasks.js'
import { boardPage, boardQuery } from './crm-board.js'
import { crmOverview, workPage } from './crm-overview.js'
import { z } from 'zod'
import { createCarSchema, createLeadSchema } from '@tpc/lib/validators'
import type { FastifyPluginAsync } from 'fastify'
import { Prisma, Role, type CrmStage } from '@tpc/db'
import { BusinessError, ConflictError, ForbiddenError, NotFoundError } from '../../lib/errors.js'
import { alertConfig, startCrmAlerts } from '../../lib/crm-alerts.js'
import { lookupPlate } from './crm-plate.js'
import { crmPhoneKey } from '@tpc/lib/formatters'
import { crmLossLabels, crmQuoteLabels, crmQuoteReleased, crmQuoteStatus, canBookWorkshop, crmModalityLabels, crmFileLabels, fileProgress, DEFAULT_CRM_DURATION, crmReservationLabels } from '@tpc/lib/business'
import { lookupContact, searchCustomers } from './crm-contact.js'

const uuid = z.string().uuid()
const date = z.string().date()
const idParam = z.object({ id: uuid })
const lookupOffset = z.number().int().min(0).max(10000).default(0)
const text = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .regex(/^[^\u0000]*$/)
const version = z.number().int().positive()
const optionalText = (schema: z.ZodType<string | undefined, z.ZodTypeDef, unknown>) =>
  z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? null : value),
    schema.nullish(),
  )
const plateSchema = z
  .string()
  .trim()
  .max(8)
  .transform((value) => value.replace(/^([a-z]{3})-/i, '$1'))
  .pipe(createCarSchema.shape.plate)
const createSchema = z
  .object({
    id: uuid,
    leadId: uuid.optional(),
    client: text(120, 2),
    email: optionalText(createLeadSchema.shape.email),
    phone: optionalText(createLeadSchema.shape.phone),
    ...createCarSchema.pick({ brand: true, model: true, year: true }).shape,
    plate: optionalText(plateSchema),
    service: text(120),
    modality: z.enum(['WORKSHOP', 'FILE']).default('WORKSHOP'),
    notes: text(1500, 0),
    assigneeId: uuid.nullable(),
    walkIn: z.boolean().default(false),
    plannedDay: date.optional(),
    plannedTime: bookingTime.optional(),
    plannedDuration: bookingDuration.optional(),
  })
  .strict()
const actionSchema = z.discriminatedUnion('action', [
  z.object({ version, action: z.literal('set-modality'), modality: z.enum(['WORKSHOP', 'FILE']) }).strict(),
  z.object({ version, action: z.literal('file-status'), status: z.enum(['WAITING_FILE', 'RECEIVED', 'ANALYSIS', 'DELIVERED']) }).strict(),
  z.object({ version, action: z.literal('assign'), assigneeId: uuid.nullable() }).strict(),
  z.object({ version, action: z.literal('task-plan'), taskId: uuid.optional(), assigneeId: uuid.nullable(), schedule: taskSchedule }).strict(),
  z.object({ version, action: z.literal('task-done'), taskId: uuid, result: text(500, 3), next: taskSchedule.optional() }).strict(),
  z.object({ version, action: z.literal('task-cancel'), taskId: uuid, reason: text(300, 3) }).strict(),
  z.object({ version, action: z.literal('evaluate') }).strict(),
  z
    .object({ version, action: z.literal('request'), assigneeId: uuid, notes: text(1000, 0) })
    .strict(),
  z
    .object({
      version,
      action: z.literal('quote'),
      scope: text(1200, 3),
      priceCents: z.number().int().positive().max(100000000),
      discountCents: z.number().int().min(0),
      special: z.boolean(),
      validUntil: date.nullish(),
    })
    .strict(),
  z.object({ version, action: z.literal('approve') }).strict(),
  z.object({ version, action: z.literal('reject'), reason: text(500, 5) }).strict(),
  z
    .object({
      version,
      action: z.literal('report'),
      confirmed: z.literal(true),
      reason: text(500, 15),
    })
    .strict(),
  z.object({ version, action: z.literal('sent') }).strict(),
  z.object({ version, action: z.literal('negotiate') }).strict(),
  z.object({ version, action: z.literal('won'), confirmed: z.literal(true) }).strict(),
  z.object({ version, action: z.literal('decline-quote'), reason: text(500, 0) }).strict(),
  z.object({ version, action: z.literal('review-quote'), decision: z.enum(['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED']), reason: text(500, 10), confirmed: z.literal(true) }).strict(),
  z.object({ version, action: z.literal('lost'), reason: z.enum(['PRICE', 'DEADLINE', 'NO_SLOT', 'COMPETITOR', 'WITHDRAWAL', 'OTHER']), detail: text(500, 0).optional() }).strict(),
  z.object({ version, action: z.literal('reopen'), reason: text(500, 3) }).strict(),
  z.object({ version, action: z.literal('schedule'), day: date, time: bookingTime.nullable(), technicianId: uuid.nullable(), durationMinutes: bookingDuration.default(DEFAULT_CRM_DURATION), status: bookingStatus.default('CONFIRMED') }).strict(),
  z.object({ version, action: z.literal('reserve'), day: date, time: bookingTime.nullable(), technicianId: uuid.nullable(), durationMinutes: bookingDuration, status: bookingStatus }).strict(),
  z.object({ version, action: z.literal('confirm-visit') }).strict(),
  z.object({ version, action: z.literal('resume-interest'), reason: text(300, 3) }).strict(),
  z.object({ version, action: z.literal('arrive') }).strict(),
  z.object({ version, action: z.literal('priority'), reason: text(300, 5).nullable() }).strict(),
  z.object({ version, action: z.literal('start'), technicianId: uuid }).strict(),
  z
    .object({
      version,
      action: z.literal('finish'),
      tags: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
      note: z.string().trim().max(300).optional(),
    })
    .strict(),
  z.object({ version, action: z.literal('cancel'), reason: text(300, 3), keepInterest: z.boolean().default(false) }).strict(),
])
const staff = { role: { in: [Role.ADMIN, Role.STAFF] }, deletedAt: null, pendingDeletion: false }
const person = { select: { id: true, name: true } }
const currentTeam = { orderBy: { revision: 'desc' as const } }
const summary = {
  owner: person,
  assignee: person,
  tasks: { where: { status: 'OPEN' as const }, take: 1 },
  events: { where: { action: 'lost' }, orderBy: { version: 'desc' as const }, take: 1, select: { lossReason: true, lossDetail: true } },
  appointment: { include: { technician: person } },
  quotes: {
    orderBy: { revision: 'desc' as const },
    take: 1,
    include: { alert: { select: { state: true } }, author: person, decisionBy: person },
  },
}
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const conflict = () =>
  new ConflictError('CRM_STALE', 'Outro usuário fez uma alteração. Atualize a ficha.')
function check(
  value: unknown,
  message = 'Essa ação não está disponível nesta etapa.',
): asserts value {
  if (!value) throw new BusinessError('CRM_RULE', message)
}
async function member(tx: Prisma.TransactionClient, id: string) {
  const user = await tx.user.findFirst({ where: { id, ...staff }, ...person })
  check(user, 'Selecione um integrante ativo da equipe.')
  return user
}

export const crmRoutes: FastifyPluginAsync = async (app) => {
  const db = app.prisma
  app.addHook('preHandler', app.requireRole(Role.STAFF))
  registerConversationRoutes(app)
  registerSavedViewRoutes(app)
  const stop = startCrmAlerts(db, () => app.log.warn('CRM alert processing failed'))
  app.addHook('onClose', async () => stop())

  // A placa não deve aparecer na URL nem nos logs de acesso.
  app.post('/admin/crm/plate-lookup', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { plate } = z.object({ plate: plateSchema }).strict().parse(req.body)
    return lookupPlate(db, plate)
  })

  app.post('/admin/crm/phone-lookup', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { phone, offset } = z.object({
      phone: createLeadSchema.shape.phone.unwrap().transform(crmPhoneKey).pipe(z.string().min(1)),
      offset: lookupOffset,
    }).strict().parse(req.body)
    return lookupContact(db, { phone }, offset)
  })

  app.post('/admin/crm/email-lookup', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { email, offset } = z
      .object({ email: createLeadSchema.shape.email, offset: lookupOffset })
      .strict()
      .parse(req.body)
    return lookupContact(db, { email }, offset)
  })

  app.post('/admin/crm/name-search', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { name } = z.object({ name: z.string().trim().min(2).max(120) }).strict().parse(req.body)
    return searchCustomers(db, name)
  })

  app.post('/admin/crm/customer-lookup', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { customer, offset } = z.object({
      customer: z.object({
        client: z.string().trim().min(2).max(120),
        email: z.string().max(200).nullable(),
        phone: z.string().max(30).nullable(),
        dealId: z.string().uuid().nullable(),
      }).strict(),
      offset: lookupOffset,
    }).strict().parse(req.body)
    return lookupContact(db, { customer }, offset)
  })

  app.get('/admin/crm/team', async (req) => {
    const [people, team] = await Promise.all([
      db.user.findMany({ where: staff, ...person, orderBy: { name: 'asc' } }),
      db.crmTeam.findFirst(currentTeam),
    ])
    return {
      people,
      me: req.user!.id,
      admin: req.user!.role === Role.ADMIN,
      thomasId: team?.thomasId ?? null,
      secretaryIds: team?.secretaryIds ?? [],
      revision: team?.revision ?? 0,
      alertReady: !!alertConfig(),
      today: today(),
    }
  })
  app.put('/admin/crm/team', async (req) => {
    if (req.user!.role !== Role.ADMIN) throw new ForbiddenError()
    const body = z
      .object({
        thomasId: uuid.nullable(),
        secretaryIds: z.array(uuid).max(50),
        revision: z.number().int().nonnegative(),
      })
      .strict()
      .parse(req.body)
    return db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(831021)`
      if (((await tx.crmTeam.findFirst(currentTeam))?.revision ?? 0) !== body.revision)
        throw conflict()
      const ids = body.thomasId ? [...body.secretaryIds, body.thomasId] : body.secretaryIds
      check(
        (await tx.user.count({ where: { ...staff, id: { in: ids } } })) === ids.length,
        'Escolha usuários ativos e distintos para os dois papéis.',
      )
      return tx.crmTeam.create({
        data: { thomasId: body.thomasId, secretaryIds: body.secretaryIds, changedBy: req.user!.id },
      })
    })
  })

  app.get('/admin/crm/overview', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { period } = z.object({ period: z.enum(['month', '7d', '30d']).default('month') }).parse(req.query)
    return crmOverview(db, period)
  })

  app.get('/admin/crm/worklist', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { task, offset } = z.object({
      task: z.enum(['approval', 'prepare', 'send', 'evaluate', 'follow']),
      offset: z.coerce.number().int().min(0).max(2147483647).default(0),
    }).parse(req.query)
    return workPage(db, task, offset)
  })

  app.get('/admin/crm/reminders', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const where = dueReminderWhere(req.user!.id)
    const [unread, items] = await Promise.all([
      db.crmTask.count({ where: { ...where, reminderReadAt: null } }),
      db.crmTask.findMany({
        where, orderBy: [{ reminderReadAt: { sort: 'asc', nulls: 'first' } }, { dueAt: 'asc' }, { id: 'asc' }],
        take: 30,
        select: { id: true, title: true, dueAt: true, revision: true, reminderReadAt: true,
          deal: { select: { id: true, number: true, client: true } } },
      }),
    ])
    return { unread, items }
  })

  app.post('/admin/crm/reminders/read', async (req) => {
    const { id, revision } = z.object({ id: uuid, revision: version }).strict().parse(req.body)
    await db.crmTask.updateMany({
      where: { ...dueReminderWhere(req.user!.id), id, revision, reminderReadAt: null },
      data: { reminderReadAt: new Date() },
    })
    return { ok: true }
  })

  // A busca contém dados pessoais. Receba os filtros no corpo e não armazene a resposta em cache.
  app.post('/admin/crm/board', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const input = boardQuery.parse(req.body)
    return db.$transaction(async (tx) => {
      const { ids, ...page } = await boardPage(tx, input, req.user!.id)
      const rows = await tx.crmDeal.findMany({ where: { id: { in: ids } }, include: summary })
      const summaries = await conversationSummaries(tx, ids)
      const byId = new Map(rows.map(row => [row.id, { ...row, conversation: summaries.get(row.id) }]))
      return { ...page, items: ids.flatMap(id => byId.get(id) ?? []) }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  })

  app.get('/admin/crm', async (req) => {
    const { cursor } = z.object({ cursor: uuid.optional() }).parse(req.query)
    const rows = await db.crmDeal.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 61,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: summary,
    })
    return { items: rows.slice(0, 60), next: rows.length > 60 ? rows[59]!.id : null }
  })

  app.get('/admin/crm/agenda/availability', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const query = z.object({ day: date, dealId: uuid.optional(), technicianId: uuid.optional(), durationMinutes: z.coerce.number().int().min(15).max(720).default(DEFAULT_CRM_DURATION) }).strict().parse(req.query)
    check(query.day >= today(), 'Escolha hoje ou uma data futura.')
    if (query.technicianId) await member(db, query.technicianId)
    return workshopAvailability(db, { day: query.day, dealId: query.dealId, durationMinutes: query.durationMinutes, technicianId: query.technicianId ?? null, time: null })
  })

  app.get('/admin/crm/agenda', async (req) => {
    const { day } = z.object({ day: date }).parse(req.query)
    const [mode, items, requests, markers] = await Promise.all([
      db.crmDay.findUnique({ where: { day } }),
      db.crmDeal.findMany({
        where: { modality: 'WORKSHOP', appointment: { day, status: { not: 'CANCELLED' } } },
        include: summary,
        orderBy: { createdAt: 'asc' },
      }),
      db.solicitacao.findMany({
        where: {
          scheduledDate: {
            gte: new Date(day + 'T00:00:00Z'),
            lte: new Date(day + 'T23:59:59.999Z'),
          },
          status: { not: 'CANCELADA' },
        },
        select: { protocol: true, slot: true, status: true, service: { select: { name: true } } },
        orderBy: { scheduledDate: 'asc' },
      }),
      db.crmAgendaMarker.findMany({
        where: { day },
        orderBy: { createdAt: 'asc' },
        select: { id: true, day: true, title: true, color: true, note: true, createdAt: true },
      }),
    ])
    return {
      priority: mode?.priority ?? false,
      items,
      requests,
      markers: markers.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    }
  })

  app.get('/admin/crm/agenda/month', async (req) => {
    const { month } = z
      .object({ month: z.string().regex(/^\d{4}-\d{2}$/, 'Mês inválido (YYYY-MM).') })
      .parse(req.query)
    const [yearStr, monthStr] = month.split('-')
    const year = Number(yearStr)
    const monthIndex = Number(monthStr) - 1
    const lastDayNum = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
    const startDay = `${month}-01`
    const endDay = `${month}-${String(lastDayNum).padStart(2, '0')}`

    const [appointments, requests, markers] = await Promise.all([
      db.crmAppointment.findMany({
        where: { day: { gte: startDay, lte: endDay }, status: { not: 'CANCELLED' }, deal: { modality: 'WORKSHOP' } },
        select: { day: true, arrivedAt: true, startedAt: true, completedAt: true },
      }),
      db.solicitacao.findMany({
        where: {
          scheduledDate: {
            gte: new Date(startDay + 'T00:00:00Z'),
            lte: new Date(endDay + 'T23:59:59.999Z'),
          },
          status: { not: 'CANCELADA' },
        },
        select: { scheduledDate: true },
      }),
      db.crmAgendaMarker.findMany({
        where: { day: { gte: startDay, lte: endDay } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, day: true, title: true, color: true },
      }),
    ])

    const days: Record<
      string,
      {
        appointments: number
        requests: number
        markers: { id: string; title: string; color: string }[]
      }
    > = {}
    const ensure = (d: string) =>
      (days[d] ??= { appointments: 0, requests: 0, markers: [] })

    for (const a of appointments) ensure(a.day).appointments += 1
    for (const r of requests) {
      const d = r.scheduledDate.toISOString().slice(0, 10)
      ensure(d).requests += 1
    }
    for (const m of markers) {
      ensure(m.day).markers.push({ id: m.id, title: m.title, color: m.color })
    }

    return { month, days }
  })

  app.post('/admin/crm/agenda/markers', async (req) => {
    const body = z
      .object({
        day: date,
        title: z.string().trim().min(1, 'Informe o título do marcador.').max(60),
        color: z.enum(['red', 'yellow', 'green', 'blue', 'purple']).default('red'),
        note: z.string().trim().max(240).optional(),
      })
      .strict()
      .parse(req.body)

    const created = await db.crmAgendaMarker.create({
      data: {
        day: body.day,
        title: body.title,
        color: body.color,
        note: body.note || null,
        createdBy: req.user!.id,
      },
      select: { id: true, day: true, title: true, color: true, note: true, createdAt: true },
    })
    return { marker: { ...created, createdAt: created.createdAt.toISOString() } }
  })

  app.delete('/admin/crm/agenda/markers/:id', async (req) => {
    const { id } = idParam.parse(req.params)
    const deleted = await db.crmAgendaMarker.deleteMany({ where: { id } })
    if (!deleted.count) throw new NotFoundError('Marcador')
    return { ok: true }
  })

  // Alertas acionáveis de follow-up (propostas paradas >= 48h) e pós-venda (5 a 30 dias após entrega).
  app.get('/admin/crm/followups', async () => {
    const now = Date.now()
    const staleCutoff = new Date(now - 48 * 60 * 60 * 1000)
    const postSaleMin = new Date(now - 30 * 24 * 60 * 60 * 1000)
    const postSaleMax = new Date(now - 5 * 24 * 60 * 60 * 1000)

    const [staleDeals, completedDeals] = await Promise.all([
      db.crmDeal.findMany({
        where: {
          stage: { in: ['SENT', 'NEGOTIATE'] },
          quotes: { some: { state: 'SENT', OR: [{ validUntil: null }, { validUntil: { gte: today() } }] } },
          tasks: { none: { status: 'OPEN' } },
          updatedAt: { lte: staleCutoff },
        },
        orderBy: { updatedAt: 'asc' },
        take: 25,
        include: {
          assignee: person,
          quotes: {
            orderBy: { revision: 'desc' },
            take: 1,
            select: { priceCents: true, discountCents: true, revision: true },
          },
          events: {
            where: { action: 'followup' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true },
          },
        },
      }),
      db.crmDeal.findMany({
        where: {
          appointment: {
            completedAt: { gte: postSaleMin, lte: postSaleMax },
          },
        },
        orderBy: { appointment: { completedAt: 'asc' } },
        take: 25,
        include: {
          assignee: person,
          appointment: { select: { completedAt: true } },
          events: {
            where: { action: 'followup' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true },
          },
        },
      }),
    ])

    type FollowUpItem = {
      id: string
      kind: 'PROPOSAL_STALE' | 'POST_SALE'
      client: string
      vehicle: string
      plate: string | null
      phone: string | null
      service: string
      assigneeName: string
      daysAgo: number
      totalCents: number | null
      referenceAt: string
    }

    const items: FollowUpItem[] = []

    for (const d of staleDeals) {
      const lastFollow = d.events[0]?.createdAt
      if (lastFollow && lastFollow > staleCutoff) continue
      const refTime = lastFollow && lastFollow > d.updatedAt ? lastFollow : d.updatedAt
      const daysAgo = Math.max(2, Math.floor((now - refTime.getTime()) / (24 * 60 * 60 * 1000)))
      const q = d.quotes[0]
      items.push({
        id: d.id,
        kind: 'PROPOSAL_STALE',
        client: d.client,
        vehicle: d.vehicle,
        plate: d.plate,
        phone: d.phone,
        service: d.service,
        assigneeName: d.assignee?.name ?? 'Sem responsável',
        daysAgo,
        totalCents: q ? q.priceCents - q.discountCents : null,
        referenceAt: refTime.toISOString(),
      })
    }

    for (const d of completedDeals) {
      const completedAt = d.appointment?.completedAt
      if (!completedAt) continue
      const lastFollow = d.events[0]?.createdAt
      if (lastFollow && lastFollow >= completedAt) continue
      const daysAgo = Math.max(5, Math.floor((now - completedAt.getTime()) / (24 * 60 * 60 * 1000)))
      items.push({
        id: d.id,
        kind: 'POST_SALE',
        client: d.client,
        vehicle: d.vehicle,
        plate: d.plate,
        phone: d.phone,
        service: d.service,
        assigneeName: d.assignee?.name ?? 'Sem responsável',
        daysAgo,
        totalCents: null,
        referenceAt: completedAt.toISOString(),
      })
    }

    items.sort((a, b) => b.daysAgo - a.daysAgo)
    return {
      items,
      counts: {
        proposalStale: items.filter((i) => i.kind === 'PROPOSAL_STALE').length,
        postSale: items.filter((i) => i.kind === 'POST_SALE').length,
      },
    }
  })

  app.post('/admin/crm/:id/followup-done', async (req) => {
    const { id } = idParam.parse(req.params)
    const body = z
      .object({
        kind: z.enum(['PROPOSAL_STALE', 'POST_SALE']),
        note: z.string().trim().max(240).optional(),
      })
      .strict()
      .parse(req.body)
    const actor = req.user!.id

    return db.$transaction(async (tx) => {
      const deal = await tx.crmDeal.findUnique({
        where: { id },
        select: { id: true, version: true },
      })
      if (!deal) throw new NotFoundError('Oportunidade')

      const nextVersion = deal.version + 1
      const label =
        body.kind === 'POST_SALE'
          ? 'Contato de pós-venda realizado'
          : 'Follow-up de proposta realizado'

      await tx.crmEvent.create({
        data: {
          dealId: id,
          version: deal.version,
          actorId: actor,
          action: 'followup',
          detail: body.note ? `${label} · ${body.note}` : label,
        },
      })
      await tx.crmDeal.update({
        where: { id },
        data: { version: nextVersion },
      })
      return { ok: true }
    })
  })
  app.put('/admin/crm/agenda', async (req) => {
    const { day, priority } = z
      .object({ day: date, priority: z.boolean() })
      .strict()
      .parse(req.body)
    const data = { priority, changedBy: req.user!.id }
    return db.crmDay.upsert({ where: { day }, create: { day, ...data }, update: data })
  })

  app.get('/admin/crm/:id', async (req) => {
    const { id } = idParam.parse(req.params)
    const deal = await db.crmDeal.findUnique({
      where: { id },
      include: {
        ...summary,
        quotes: { ...summary.quotes, take: undefined },
        events: { include: { actor: person }, orderBy: { version: 'desc' } },
      },
    })
    if (!deal) throw new NotFoundError('Oportunidade')
    // Atualiza apenas a apresentação dos eventos antigos, preservando o registro original.
    for (const event of deal.events) {
      if (event.action === 'quote') {
        event.detail = event.detail.replace(/ · aguarda aprovação do Thomas$/, ' · Aguardando aprovação')
      } else if (event.action === 'approve') {
        event.detail = event.detail.replace(/^Aprovação direta do Thomas · /, 'Aprovação direta · ')
      } else if (event.action === 'reject') {
        event.detail = event.detail.replace(/^Recusado pelo Thomas · /, 'Orçamento recusado · ')
      }
    }
    // Vínculo CRM <-> Garagem: cruza placa, e-mail ou telefone com User e Car
    // existentes para exibir ficha técnica, ECU e Stage dentro do atendimento.
    const phoneDigits = deal.phone ? deal.phone.replace(/\D/g, '') : ''
    const phoneSuffix = phoneDigits.length >= 10 ? phoneDigits.slice(-10) : ''
    const [matchedCarByPlate, matchedUser] = await Promise.all([
      deal.plate
        ? db.car.findFirst({
            where: { plate: deal.plate, deletedAt: null },
            include: {
              user: { select: { id: true, name: true, email: true } },
              technicalProfile: { select: { ecuModel: true, engineCode: true } },
              _count: { select: { modifications: { where: { deletedAt: null } } } },
            },
          })
        : Promise.resolve(null),
      deal.email || phoneSuffix
        ? db.user.findFirst({
            where: {
              deletedAt: null,
              OR: [
                ...(deal.email ? [{ email: { equals: deal.email, mode: 'insensitive' as const } }] : []),
                ...(phoneSuffix ? [{ phone: { endsWith: phoneSuffix } }] : []),
              ],
            },
            select: {
              id: true,
              name: true,
              email: true,
              cars: {
                where: { deletedAt: null },
                orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                include: {
                  technicalProfile: { select: { ecuModel: true, engineCode: true } },
                  _count: { select: { modifications: { where: { deletedAt: null } } } },
                },
              },
            },
          })
        : Promise.resolve(null),
    ])

    const linkedCarRow = matchedCarByPlate ?? matchedUser?.cars[0] ?? null
    const linkedUserRow = matchedCarByPlate?.user ?? (matchedUser ? { id: matchedUser.id, name: matchedUser.name, email: matchedUser.email } : null)
    const garageContext =
      linkedUserRow || linkedCarRow
        ? {
            user: linkedUserRow,
            car: linkedCarRow
              ? {
                  id: linkedCarRow.id,
                  brand: linkedCarRow.brand,
                  model: linkedCarRow.model,
                  year: linkedCarRow.year,
                  plate: linkedCarRow.plate,
                  mapState: linkedCarRow.mapState,
                  mileage: linkedCarRow.mileage,
                  ecuModel: linkedCarRow.technicalProfile?.ecuModel ?? null,
                  engineCode: linkedCarRow.technicalProfile?.engineCode ?? null,
                  modificationsCount: linkedCarRow._count.modifications,
                }
              : null,
          }
        : null

    const conversations = await conversationSummaries(db, [id])
    return { ...deal, garageContext, conversation: conversations.get(id) }
  })

  app.post('/admin/crm', async (req) => {
    const { walkIn, plannedDay, plannedTime, plannedDuration, ...data } = createSchema.parse(req.body)
    check(!plannedDay || (!walkIn && plannedDay >= today()), 'Escolha hoje ou uma data futura.')
    check(!plannedTime || plannedDay, 'Selecione a data da visita.')
    check(data.modality === 'WORKSHOP' || (!walkIn && !plannedDay), 'Serviços por arquivo não entram na agenda da oficina.')
    const actor = req.user!.id
    try {
      return await db.$transaction(async (tx) => {
        if (data.assigneeId) await member(tx, data.assigneeId)
        if (data.leadId)
          check(
            await tx.lead.findUnique({ where: { id: data.leadId }, select: { id: true } }),
            'Lead inexistente.',
          )
        const existing = await tx.crmDeal.findFirst({ where: data.leadId ? { leadId: data.leadId } : { id: data.id }, select: { id: true } })
        if (existing) return existing
        if (plannedDay && plannedTime) await lockAndCheckBooking(tx, { dealId: data.id, day: plannedDay, time: plannedTime, durationMinutes: plannedDuration ?? DEFAULT_CRM_DURATION, technicianId: null })
        return tx.crmDeal.create({
          data: {
            ...data,
            fileStatus: data.modality === 'FILE' ? 'WAITING_FILE' : null,
            vehicle: [data.brand, data.model, data.year].join(' '),
            ownerId: actor,
            ...(plannedDay
              ? { appointment: { create: { day: plannedDay, time: plannedTime, durationMinutes: plannedDuration ?? DEFAULT_CRM_DURATION } } }
              : walkIn
                ? { appointment: { create: { day: today(), arrivedAt: new Date() } } }
                : {}),
            events: {
              create: {
                version: 1,
                actorId: actor,
                action: 'create',
                detail: plannedDay
                  ? 'Visita prevista · ' + plannedDay + ' · ' + (plannedTime ?? 'sem horário fixo')
                  : walkIn
                    ? 'Chegada sem agendamento'
                    : 'Oportunidade aberta',
              },
            },
          },
          select: { id: true },
        })
      })
    } catch (err) {
      if ((err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') || (err instanceof ConflictError && err.code === 'CRM_SLOT_TAKEN')) {
        const existing = await db.crmDeal.findFirst({
          where: data.leadId ? { leadId: data.leadId } : { id: data.id },
          select: { id: true },
        })
        if (existing) return existing
      }
      throw err
    }
  })

  app.post('/admin/crm/:id/actions', async (req) => {
    const { id } = idParam.parse(req.params)
    const body = actionSchema.parse(req.body)
    const actor = req.user!.id
    return db.$transaction(async (tx) => {
      // O incremento e todas as mudanças são revertidos juntos se alguma regra falhar.
      const changed = await tx.crmDeal.updateMany({
        where: { id, version: body.version },
        data: { version: { increment: 1 } },
      })
      if (!changed.count) throw conflict()
      const deal = await tx.crmDeal.findUniqueOrThrow({ where: { id }, include: summary })
      const quote = deal.quotes[0]
      const visit = deal.appointment?.status === 'CANCELLED' ? null : deal.appointment
      const team = await tx.crmTeam.findFirst(currentTeam)
      const thomas = team?.thomasId === actor
      const secretary = team?.secretaryIds.includes(actor) ?? false
      const canQuote = secretary || thomas
      const allowed = (...stages: CrmStage[]) => check(stages.includes(deal.stage))
      const visitWhere = { dealId: id }
      let stage = deal.stage,
        assigneeId = deal.assigneeId,
        bookingInterest = deal.bookingInterest,
        detail = '',
        eventAction: string = body.action
      switch (body.action) {
        case 'set-modality':
          allowed('QUALIFY', 'EVALUATE', 'QUOTE')
          check(!visit && (!quote || quote.state === 'DRAFT') && (!deal.fileStatus || deal.fileStatus === 'WAITING_FILE'), 'Conclua ou revise o atendimento atual antes de alterar a modalidade.')
          check(deal.modality !== body.modality, 'A modalidade já está definida.')
          await tx.crmDeal.update({ where: { id }, data: { modality: body.modality, fileStatus: body.modality === 'FILE' ? 'WAITING_FILE' : null } })
          detail = 'Modalidade alterada · ' + crmModalityLabels[body.modality]
          break
        case 'file-status': {
          check(deal.modality === 'FILE' && deal.stage !== 'LOST' && deal.fileStatus, 'Esta oportunidade não está em atendimento por arquivo.')
          check(fileProgress.indexOf(body.status) === fileProgress.indexOf(deal.fileStatus) + 1, 'Avance para a próxima etapa do arquivo.')
          check(body.status !== 'DELIVERED' || (deal.stage === 'WON' && quote?.state === 'ACCEPTED' && crmQuoteReleased(quote)), 'Confirme o aceite do orçamento antes de registrar a entrega.')
          await tx.crmDeal.update({ where: { id }, data: { fileStatus: body.status } })
          detail = 'Arquivo · ' + crmFileLabels[body.status]
          break
        }
        case 'assign':
          check(deal.stage !== 'WON' && deal.stage !== 'LOST', 'Oportunidade encerrada.')
          detail = 'Responsável pela próxima ação · ' + (body.assigneeId ? (await member(tx, body.assigneeId)).name : 'Sem responsável')
          assigneeId = body.assigneeId
          break
        case 'task-plan': {
          check(deal.stage !== 'WON' && deal.stage !== 'LOST', 'Oportunidade encerrada.')
          const current = deal.tasks[0]
          check(current ? current.id === body.taskId : !body.taskId, 'Atualize a tarefa antes de salvar.')
          if (body.assigneeId) await member(tx, body.assigneeId)
          assigneeId = body.assigneeId
          if (current) {
            const dueAt = await taskDueAt(tx, body.schedule)
            const moved = dueAt.getTime() !== current.dueAt.getTime()
            await tx.crmTask.update({
              where: { id: current.id },
              data: { title: body.schedule.title, dueAt,
                ...(moved ? { revision: { increment: 1 }, reminderReadAt: null } : {}) },
            })
            detail = 'Retorno atualizado · ' + describeTask(current.title, current.dueAt) + ' → ' + describeTask(body.schedule.title, dueAt)
          } else {
            const task = await createTask(tx, id, body.schedule)
            detail = 'Retorno programado · ' + describeTask(task.title, task.dueAt)
          }
          break
        }
        case 'task-done':
        case 'task-cancel': {
          check(deal.stage !== 'WON' && deal.stage !== 'LOST', 'Oportunidade encerrada.')
          const current = deal.tasks[0]
          check(current && current.id === body.taskId, 'Tarefa não está mais aberta.')
          const done = body.action === 'task-done'
          const result = done ? body.result : body.reason
          await tx.crmTask.update({
            where: { id: current.id },
            data: { status: done ? 'DONE' : 'CANCELLED', closedAt: new Date(), result },
          })
          detail = (done ? 'Retorno concluído · ' : 'Retorno cancelado · ') + describeTask(current.title, current.dueAt) + ' · ' + result
          if (body.action === 'task-done' && body.next) {
            const task = await createTask(tx, id, body.next)
            detail += ' · Próximo retorno: ' + describeTask(task.title, task.dueAt)
          }
          break
        }
        case 'evaluate':
          allowed('QUALIFY')
          stage = 'EVALUATE'
          detail = 'Avaliação técnica solicitada'
          break
        case 'request':
          allowed('QUALIFY', 'EVALUATE', 'QUOTE')
          check(
            team?.secretaryIds.includes(body.assigneeId) || team?.thomasId === body.assigneeId,
            'Vincule um responsável pelos orçamentos na equipe.',
          )
          detail =
            'Orçamento solicitado a ' +
            (await member(tx, body.assigneeId)).name +
            ' · ' +
            body.notes
          assigneeId = body.assigneeId
          stage = 'QUOTE'
          break
        case 'quote': {
          if (!canQuote) throw new ForbiddenError()
          allowed('QUALIFY', 'EVALUATE', 'QUOTE', 'SENT', 'NEGOTIATE', 'WON')
          check(deal.stage !== 'WON' || (!visit && deal.fileStatus !== 'DELIVERED'), 'Cancele a visita ativa antes de revisar uma venda aceita.')
          check(!body.validUntil || body.validUntil >= today(), 'A validade deve ser de hoje em diante.')
          check(body.discountCents < body.priceCents, 'O desconto deve ser menor que o preço.')
          const special = body.special || deal.service === 'Serviço especial'
          const approval = body.discountCents > 0 || special ? 'PENDING' : 'STANDARD'
          const revision = (quote?.revision ?? 0) + 1
          if (quote) {
            await tx.crmQuote.update({ where: { id: quote.id }, data: { state: 'SUPERSEDED', supersededAt: new Date() } })
          }
          await tx.crmQuote.create({
            data: {
              dealId: id,
              revision,
              scope: body.scope,
              priceCents: body.priceCents,
              discountCents: body.discountCents,
              special,
              approval,
              validUntil: body.validUntil ?? null,
              authorId: actor,
            },
          })
          stage = 'QUOTE'
          assigneeId = actor
          detail =
            'Orçamento v' +
            revision +
            (approval === 'PENDING' ? ' · Aguardando aprovação' : ' · liberado')
          break
        }
        case 'approve':
        case 'report':
        case 'reject': {
          const reported = body.action === 'report'
          if (reported ? !secretary : !thomas) throw new ForbiddenError()
          allowed('QUOTE')
          check(quote?.approval === 'PENDING' && quote.state === 'DRAFT', 'Esta versão não aguarda aprovação.')
          check(crmQuoteStatus(quote, today()) !== 'EXPIRED', 'O orçamento venceu. Crie uma nova versão.')
          if (reported) {
            check(team?.thomasId, 'Defina o responsável pela aprovação antes de registrar a autorização.')
            await member(tx, team.thomasId)
          }
          const approval = reported ? 'REPORTED' : body.action === 'approve' ? 'DIRECT' : 'REJECTED'
          await tx.crmQuote.update({
            where: { id: quote.id },
            data: {
              approval,
              decisionById: actor,
              decidedAt: new Date(),
              justification: 'reason' in body ? body.reason : null,
              ...(reported ? { alert: { create: {} } } : {}),
            },
          })
          detail =
            (reported
              ? 'Autorização externa declarada pela secretaria'
              : approval === 'DIRECT'
                ? 'Aprovação direta'
                : 'Orçamento recusado') +
            ' · v' +
            quote.revision
          break
        }
        case 'sent':
          if (!canQuote) throw new ForbiddenError()
          allowed('QUOTE')
          check(quote?.state === 'DRAFT' && crmQuoteReleased(quote), 'A versão atual ainda não está liberada.')
          check(crmQuoteStatus(quote, today()) !== 'EXPIRED', 'O orçamento venceu. Crie uma nova versão.')
          await tx.crmQuote.update({ where: { id: quote.id }, data: { state: 'SENT', sentAt: new Date() } })
          stage = 'SENT'
          detail = 'Envio manual registrado · orçamento v' + quote.revision
          break
        case 'negotiate':
          allowed('SENT')
          check(quote?.state === 'SENT', 'Confirme o histórico da proposta antes de negociar.')
          stage = 'NEGOTIATE'
          detail = 'Negociação iniciada'
          break
        case 'won':
          allowed('SENT', 'NEGOTIATE')
          check(quote?.state === 'SENT' && crmQuoteReleased(quote), 'Registre o envio da versão atual e confira a liberação interna.')
          check(crmQuoteStatus(quote, today()) !== 'EXPIRED', 'O orçamento venceu. Crie uma nova versão.')
          await tx.crmQuote.update({ where: { id: quote.id }, data: { state: 'ACCEPTED', acceptedAt: new Date() } })
          stage = 'WON'
          bookingInterest = true
          if (visit && !visit.completedAt && deal.modality === 'WORKSHOP') await tx.crmAppointment.update({ where: visitWhere, data: { quoteId: quote.id } })
          detail = 'Aceite do cliente registrado · v' + quote.revision
          break
        case 'decline-quote':
          allowed('SENT', 'NEGOTIATE')
          check(quote?.state === 'SENT', 'Esta versão não está aguardando uma resposta.')
          await tx.crmQuote.update({ where: { id: quote.id }, data: { state: 'DECLINED', declinedAt: new Date(), declineReason: body.reason || null } })
          stage = 'NEGOTIATE'
          detail = 'Recusa do cliente · v' + quote.revision + (body.reason ? ' · ' + body.reason : '')
          break
        case 'review-quote': {
          if (!canQuote) throw new ForbiddenError()
          check(deal.stage !== 'LOST' && quote?.state === 'REVIEW', 'Esta versão não precisa de conferência.')
          check(deal.stage !== 'WON' || body.decision === 'ACCEPTED', 'Para alterar a venda, crie uma nova versão.')
          check(body.decision === 'DRAFT' || crmQuoteReleased(quote), 'Confira a aprovação interna ou crie uma nova versão.')
          check(body.decision === 'DECLINED' || !quote.validUntil || quote.validUntil >= today(), 'O orçamento venceu. Crie uma nova versão.')
          const now = new Date()
          await tx.crmQuote.update({ where: { id: quote.id }, data: {
            state: body.decision,
            sentAt: body.decision === 'DRAFT' ? null : quote.sentAt ?? (body.decision === 'SENT' ? now : null),
            acceptedAt: body.decision === 'ACCEPTED' ? quote.acceptedAt ?? now : null,
            declinedAt: body.decision === 'DECLINED' ? now : null,
            declineReason: body.decision === 'DECLINED' ? body.reason : null,
          } })
          stage = { DRAFT: 'QUOTE', SENT: 'SENT', ACCEPTED: 'WON', DECLINED: 'NEGOTIATE' }[body.decision] as CrmStage
          if (body.decision === 'ACCEPTED' && deal.stage !== 'WON') {
            eventAction = 'won'
            bookingInterest = true
            if (visit && !visit.completedAt && deal.modality === 'WORKSHOP') await tx.crmAppointment.update({ where: visitWhere, data: { quoteId: quote.id } })
          }
          detail = 'Conferência da proposta v' + quote.revision + ' · ' + crmQuoteLabels[body.decision] + ' · ' + body.reason
          break
        }
        case 'lost':
          allowed('QUALIFY', 'EVALUATE', 'QUOTE', 'SENT', 'NEGOTIATE')
          check(!visit || visit.completedAt, 'Cancele ou conclua o atendimento da agenda antes de encerrar.')
          check(body.reason !== 'OTHER' || (body.detail?.length ?? 0) >= 3, 'Descreva o motivo da perda.')
          stage = 'LOST'
          detail = 'Perda · ' + crmLossLabels[body.reason] + (body.detail ? ' · ' + body.detail : '')
          break
        case 'reopen': {
          allowed('LOST')
          const loss = await tx.crmEvent.findFirst({ where: { dealId: id, action: 'lost' }, orderBy: { version: 'desc' }, select: { previousStage: true } })
          stage = loss?.previousStage ?? 'QUALIFY'
          detail = 'Oportunidade reaberta · ' + body.reason
          break
        }
        case 'resume-interest':
          check(deal.modality === 'WORKSHOP' && deal.stage === 'WON' && quote?.state === 'ACCEPTED' && crmQuoteReleased(quote) && !visit && !bookingInterest, 'Esta oportunidade não aguarda confirmação de interesse.')
          bookingInterest = true
          detail = 'Interesse em reagendar confirmado · ' + body.reason
          break
        case 'reserve':
        case 'schedule': {
          check(deal.modality === 'WORKSHOP', 'Serviços por arquivo não entram na agenda da oficina.')
          check(deal.stage !== 'LOST' && !visit?.arrivedAt && !visit?.completedAt)
          const commercial = deal.stage === 'WON'
          if (body.action === 'reserve' || commercial) {
            check(canBookWorkshop(deal) || (commercial && bookingInterest && quote?.state === 'ACCEPTED' && !!quote.acceptedAt && crmQuoteReleased(quote) && visit && !visit.arrivedAt && !visit.completedAt), 'Confira o aceite, a liberação e o interesse antes de reservar.')
          } else {
            check(!!visit || quote?.state !== 'REVIEW', 'Confira o orçamento anterior antes de agendar.')
          }
          check(body.day >= today(), 'Escolha hoje ou uma data futura.')
          const tech = body.technicianId ? await member(tx, body.technicianId) : null
          await lockAndCheckBooking(tx, { dealId: id, day: body.day, time: body.time, technicianId: body.technicianId, durationMinutes: body.durationMinutes }, commercial)
          const data = { day: body.day, time: body.time, durationMinutes: body.durationMinutes, technicianId: body.technicianId, status: body.status,
            quoteId: commercial ? quote!.id : null, cancelledAt: null, cancelReason: null,
            arrivedAt: null, startedAt: null, completedAt: null, completionTags: [], completionNote: null,
            priorityReason: visit?.priorityReason ?? null,
          }
          await tx.crmAppointment.upsert({ where: visitWhere, create: { ...visitWhere, ...data }, update: data })
          detail = (visit ? 'Visita reagendada' : 'Visita reservada') + ' · ' + body.day + ' · ' + (body.time ?? 'sem horário fixo') + ' · ' + body.durationMinutes + ' min · ' + crmReservationLabels[body.status] + ' · ' + (tech?.name ?? 'sem técnico definido')
          break
        }
        case 'confirm-visit':
          check(deal.modality === 'WORKSHOP' && visit?.status === 'PENDING' && !visit.arrivedAt, 'A visita não aguarda confirmação.')
          check(!visit.quoteId || (quote?.id === visit.quoteId && quote.state === 'ACCEPTED' && crmQuoteReleased(quote)), 'Confira o aceite vigente antes de confirmar.')
          await tx.crmAppointment.update({ where: visitWhere, data: { status: 'CONFIRMED' } })
          detail = 'Reserva confirmada · ' + visit.day + ' · ' + (visit.time ?? 'sem horário fixo')
          break
        case 'arrive': {
          check(deal.modality === 'WORKSHOP', 'Serviços por arquivo não entram na agenda da oficina.')
          check(!visit?.arrivedAt && deal.stage !== 'LOST')
          const day = today()
          const data = { arrivedAt: new Date(), day, status: 'CONFIRMED' as const,
            ...(visit?.day !== day ? { time: null } : {}),
            ...(visit ? {} : { cancelledAt: null, cancelReason: null, quoteId: quote?.state === 'ACCEPTED' ? quote.id : null, technicianId: null, durationMinutes: null, startedAt: null, completedAt: null, completionTags: [], completionNote: null, priorityReason: null }),
          }
          await tx.crmAppointment.upsert({ where: visitWhere, create: { ...visitWhere, ...data }, update: data })
          detail = 'Chegada registrada'
          break
        }
        case 'priority':
          check(deal.modality === 'WORKSHOP' && visit && !visit.startedAt)
          await tx.crmAppointment.update({
            where: visitWhere,
            data: { priorityReason: body.reason },
          })
          detail = body.reason ? 'Prioridade · ' + body.reason : 'Prioridade removida'
          break
        case 'start':
          check(deal.modality === 'WORKSHOP' && visit?.arrivedAt && !visit.startedAt)
          detail = 'Atendimento iniciado · ' + (await member(tx, body.technicianId)).name
          await tx.crmAppointment.update({
            where: visitWhere,
            data: { startedAt: new Date(), technicianId: body.technicianId },
          })
          break
        case 'finish': {
          check(deal.modality === 'WORKSHOP' && visit?.startedAt && !visit.completedAt)
          const completedAt = new Date()
          const tags = body.tags ?? []
          const note = body.note?.trim() || null
          await tx.crmAppointment.update({
            where: visitWhere,
            data: { completedAt, completionTags: tags, completionNote: note },
          })
          const mins = Math.max(
            1,
            Math.round((completedAt.getTime() - visit.startedAt.getTime()) / 60000),
          )
          const duration =
            mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}min` : ''}` : `${mins}min`
          detail =
            `Atendimento concluído (${duration})` +
            (tags.length ? ' · ' + tags.join(', ') : '') +
            (note ? ' · ' + note : '')
          break
        }
        case 'cancel':
          check(deal.modality === 'WORKSHOP' && visit && !visit.completedAt)
          bookingInterest = body.keepInterest
          await tx.crmAppointment.update({ where: visitWhere, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: body.reason } })
          detail = 'Atendimento cancelado · ' + visit.day + ' · ' + (visit.time ?? 'sem horário fixo') + ' · ' + body.reason + (body.keepInterest ? ' · Interesse em reagendar' : ' · Sem interesse em reagendar registrado')
          break
      }
      if (stage === 'WON' || stage === 'LOST') {
        const cancelled = await tx.crmTask.updateMany({
          where: { dealId: id, status: 'OPEN' },
          data: { status: 'CANCELLED', closedAt: new Date(), result: 'Oportunidade encerrada' },
        })
        if (cancelled.count) detail += ' · Retorno pendente cancelado'
      } else if (assigneeId !== deal.assigneeId) {
        await tx.crmTask.updateMany({
          where: { dealId: id, status: 'OPEN' },
          data: { reminderReadAt: null, revision: { increment: 1 } },
        })
      }
      await tx.crmEvent.create({
        data: { dealId: id, version: deal.version, actorId: actor, action: eventAction, detail,
          ...(body.action === 'lost' ? { lossReason: body.reason, lossDetail: body.detail || null, previousStage: deal.stage } : {}),
        },
      })
      return tx.crmDeal.update({
        where: { id },
        data: { stage, assigneeId, bookingInterest },
        select: { id: true, version: true },
      })
    })
  })
}
