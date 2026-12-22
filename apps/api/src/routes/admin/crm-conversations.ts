import { Prisma } from '@tpc/db'
import { z } from 'zod'
import type { FastifyPluginAsync } from 'fastify'
import type { CrmConversationStatus, CrmMessageChannel, CrmMessageKind } from '@tpc/lib/business'
import { ConflictError, NotFoundError } from '../../lib/errors.js'

type Db = Prisma.TransactionClient
const uuid = z.string().uuid()
const params = z.object({ id: uuid })
const pageSize = 40

// A mensagem inicial e a resposta da triagem continuam sendo lidas do Lead.
// Não há cópia que possa ficar desatualizada quando uma resposta for registrada lá.
export const conversationJoin = () => Prisma.sql`
  LEFT JOIN "CrmConversation" cv ON cv."dealId" = d.id
  LEFT JOIN "Lead" l ON l.id = d."leadId"
  LEFT JOIN LATERAL (
    WITH relevant AS (
      SELECT m.kind::text AS kind, m."createdAt" AS at, m.number, m."expectsReply"
      FROM "CrmMessage" m WHERE m."dealId" = d.id AND m.kind IN ('INBOUND','HUMAN')
      UNION ALL SELECT 'INBOUND', l."createdAt", -2, false WHERE l.id IS NOT NULL
      UNION ALL SELECT 'HUMAN', l."repliedAt", -1, false WHERE l."repliedAt" IS NOT NULL AND l."replyMessage" IS NOT NULL
    ), last_human AS (
      SELECT at, number FROM relevant WHERE kind = 'HUMAN' ORDER BY at DESC, number DESC LIMIT 1
    ), latest AS (
      SELECT * FROM relevant ORDER BY at DESC, number DESC LIMIT 1
    )
    SELECT CASE
      WHEN cv."closedAt" IS NOT NULL THEN 'CLOSED'
      WHEN latest.kind = 'INBOUND' THEN 'REPLY'
      WHEN latest.kind = 'HUMAN' AND latest."expectsReply" THEN 'WAITING'
      WHEN latest.kind = 'HUMAN' THEN 'ANSWERED'
      ELSE 'NONE' END AS status,
      CASE WHEN cv."closedAt" IS NOT NULL THEN NULL
        WHEN latest.kind = 'INBOUND' THEN (SELECT min(r.at) FROM relevant r WHERE r.kind = 'INBOUND'
          AND (last_human.at IS NULL OR (r.at, r.number) > (last_human.at, last_human.number)))
        WHEN latest.kind = 'HUMAN' AND latest."expectsReply" THEN latest.at END AS since,
      latest.at AS "lastAt"
    FROM (SELECT 1) seed LEFT JOIN latest ON true LEFT JOIN last_human ON true
  ) conversation ON true
`

type SummaryRow = { id: string; status: CrmConversationStatus; since: Date | null; lastAt: Date | null }
export async function conversationSummaries(db: Db, ids: string[]) {
  if (!ids.length) return new Map<string, Omit<SummaryRow, 'id'>>()
  const rows = await db.$queryRaw<SummaryRow[]>(Prisma.sql`
    SELECT d.id, conversation.status, conversation.since, conversation."lastAt"
    FROM "CrmDeal" d ${conversationJoin()} WHERE d.id IN (${Prisma.join(ids)})
  `)
  return new Map(rows.map(({ id, ...summary }) => [id, summary]))
}

const historyQuery = z.object({ beforeAt: z.string().datetime().optional(), beforeNumber: z.coerce.number().int().min(-2).max(2147483647).optional() }).strict()
  .refine(value => (value.beforeAt !== undefined) === (value.beforeNumber !== undefined), 'Cursor incompleto.')

type HistoryRow = {
  id: string; number: number; kind: CrmMessageKind; channel: CrmMessageChannel;
  body: string; expectsReply: boolean; createdAt: Date; actorName: string | null; origin: 'manual' | 'lead';
}
async function history(db: Db, dealId: string, cursor: z.infer<typeof historyQuery>) {
  const before = cursor.beforeAt ? Prisma.sql`WHERE ("createdAt", number) < (${new Date(cursor.beforeAt)}, ${cursor.beforeNumber!})` : Prisma.empty
  const rows = await db.$queryRaw<HistoryRow[]>(Prisma.sql`
    WITH entries AS (
      SELECT m.id, m.number, m.kind::text, m.channel::text, m.body, m."expectsReply", m."createdAt", u.name AS "actorName", 'manual' AS origin
      FROM "CrmMessage" m LEFT JOIN "User" u ON u.id = m."actorId" WHERE m."dealId" = ${dealId}
      UNION ALL
      SELECT 'lead:' || l.id, -2, 'INBOUND', 'LANDING', coalesce(nullif(trim(l.message), ''), 'Contato recebido pelo formulário (sem mensagem)'), false, l."createdAt", NULL, 'lead'
      FROM "Lead" l JOIN "CrmDeal" d ON d."leadId" = l.id WHERE d.id = ${dealId}
      UNION ALL
      SELECT 'reply:' || l.id, -1, 'HUMAN', 'EMAIL', l."replyMessage", false, l."repliedAt", u.name, 'lead'
      FROM "Lead" l JOIN "CrmDeal" d ON d."leadId" = l.id LEFT JOIN "User" u ON u.id = l."repliedByUserId"
      WHERE d.id = ${dealId} AND l."repliedAt" IS NOT NULL AND l."replyMessage" IS NOT NULL
    )
    SELECT * FROM entries ${before} ORDER BY "createdAt" DESC, number DESC LIMIT ${pageSize + 1}
  `)
  const page = rows.slice(0, pageSize)
  const last = page.at(-1)
  return { items: page.reverse(), next: rows.length > pageSize && last ? { beforeAt: last.createdAt.toISOString(), beforeNumber: last.number } : null }
}

async function lockConversation(tx: Db, dealId: string) {
  if (!await tx.crmDeal.findUnique({ where: { id: dealId }, select: { id: true } })) throw new NotFoundError('Oportunidade')
  await tx.$executeRaw(Prisma.sql`INSERT INTO "CrmConversation" ("dealId", "version", "updatedAt") VALUES (${dealId}, 0, CURRENT_TIMESTAMP) ON CONFLICT ("dealId") DO NOTHING`)
  await tx.$queryRaw(Prisma.sql`SELECT "dealId" FROM "CrmConversation" WHERE "dealId" = ${dealId} FOR UPDATE`)
  return tx.crmConversation.findUniqueOrThrow({ where: { dealId } })
}

const messageSchema = z.object({
  id: uuid,
  kind: z.enum(['INBOUND', 'HUMAN', 'AUTOMATIC', 'NOTE']),
  channel: z.enum(['WHATSAPP', 'EMAIL', 'PHONE', 'LANDING', 'OTHER', 'INTERNAL']),
  body: z.string().trim().min(1).max(5000).regex(/^[^\u0000]*$/),
  expectsReply: z.boolean().default(false),
}).strict().superRefine((value, ctx) => {
  if ((value.kind === 'NOTE') !== (value.channel === 'INTERNAL')) ctx.addIssue({ code: 'custom', message: 'Confira o canal da mensagem.' })
  if (value.expectsReply && value.kind !== 'HUMAN') ctx.addIssue({ code: 'custom', message: 'Somente uma resposta humana pode solicitar decisão do cliente.' })
})

// Registrado sob o mesmo hook STAFF de todas as rotas do CRM.
export const registerConversationRoutes = (app: Parameters<FastifyPluginAsync>[0]) => {
  const db = app.prisma
  app.get('/admin/crm/:id/conversation', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = params.parse(req.params)
    const query = historyQuery.parse(req.query)
    return db.$transaction(async tx => {
      const deal = await tx.crmDeal.findUnique({ where: { id }, select: { id: true, number: true, client: true, vehicle: true, phone: true, service: true, conversation: { select: { version: true, closedAt: true } } } })
      if (!deal) throw new NotFoundError('Oportunidade')
      const summaries = await conversationSummaries(tx, [id])
      const page = await history(tx, id, query)
      return { deal, summary: summaries.get(id), version: deal.conversation?.version ?? 0, ...page }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead })
  })

  app.post('/admin/crm/:id/conversation/messages', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = params.parse(req.params)
    const body = messageSchema.parse(req.body)
    const actorId = req.user!.id
    return db.$transaction(async tx => {
      const active = await lockConversation(tx, id)
      const existing = await tx.crmMessage.findUnique({ where: { id: body.id } })
      if (existing) {
        if (existing.dealId !== id || existing.actorId !== actorId || existing.kind !== body.kind || existing.channel !== body.channel || existing.body !== body.body || existing.expectsReply !== body.expectsReply) throw new ConflictError('CRM_MESSAGE_REUSED', 'O identificador desta mensagem já está em uso.')
        return { id: existing.id, version: active.version }
      }
      const inserted = await tx.crmMessage.createMany({ data: { ...body, dealId: id, actorId, createdAt: new Date() }, skipDuplicates: true })
      if (!inserted.count) throw new ConflictError('CRM_MESSAGE_REUSED', 'O identificador desta mensagem já está em uso.')
      const updated = await tx.crmConversation.update({ where: { dealId: id }, data: {
        version: { increment: 1 }, ...(body.kind === 'INBOUND' && active.closedAt ? { closedAt: null } : {}),
      }, select: { version: true } })
      return { id: body.id, version: updated.version }
    })
  })

  app.post('/admin/crm/:id/conversation/state', async (req, reply) => {
    reply.header('Cache-Control', 'private, no-store')
    const { id } = params.parse(req.params)
    const { version, closed } = z.object({ version: z.number().int().nonnegative(), closed: z.boolean() }).strict().parse(req.body)
    return db.$transaction(async tx => {
      const current = await lockConversation(tx, id)
      if (!!current.closedAt === closed) return { version: current.version }
      if (current.version !== version) throw new ConflictError('CRM_CONVERSATION_STALE', 'Há novos registros na conversa. Atualize antes de alterar a situação.')
      await tx.crmMessage.create({ data: { dealId: id, kind: 'SYSTEM', channel: 'INTERNAL', body: closed ? 'Conversa resolvida pela equipe.' : 'Conversa reaberta pela equipe.', actorId: req.user!.id, createdAt: new Date() } })
      return tx.crmConversation.update({ where: { dealId: id }, data: { closedAt: closed ? new Date() : null, version: { increment: 1 } }, select: { version: true } })
    })
  })
}
