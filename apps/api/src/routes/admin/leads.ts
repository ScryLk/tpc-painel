import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { LeadStatus, Role } from '@tpc/db'
import { listLeadsQuerySchema, replyToLeadSchema } from '@tpc/lib/validators'

import { saveEmail } from '../../emails/outbox.js'
import {
  BusinessError,
  NotFoundError,
  UnauthorizedError,
} from '../../lib/errors.js'

const idParamsSchema = z.object({ id: z.string().uuid() })

const MESSAGE_PREVIEW_CHARS = 200

const truncate = (s: string, n: number): string =>
  s.length <= n ? s : `${s.slice(0, n).trimEnd()}…`

export const adminLeadsRoutes: FastifyPluginAsync = async (app) => {
  // GET /admin/leads
  app.get(
    '/admin/leads',
    { preHandler: [app.requireRole(Role.STAFF)] },
    async (request) => {
      const { status, limit, cursor } = listLeadsQuerySchema.parse(request.query)

      const where = status ? { status } : {}

      // Cursor pagination por id. `take: limit + 1` pra detectar se tem
      // próxima página sem segunda query.
      const [rows, totals] = await Promise.all([
        app.prisma.lead.findMany({
          where,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: limit + 1,
          ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
          select: {
            id: true, name: true, email: true, phone: true, vehicle: true, year: true,
            message: true, status: true, createdAt: true, repliedAt: true,
          },
        }),
        app.prisma.lead.groupBy({ by: ['status'], _count: { _all: true } }),
      ])

      const hasMore = rows.length > limit
      const items = (hasMore ? rows.slice(0, limit) : rows).map((l) => ({
        id: l.id,
        name: l.name,
        email: l.email,
        phone: l.phone,
        vehicle: l.vehicle,
        year: l.year,
        messagePreview: truncate(l.message, MESSAGE_PREVIEW_CHARS),
        status: l.status,
        createdAt: l.createdAt.toISOString(),
        repliedAt: l.repliedAt?.toISOString() ?? null,
      }))

      const counts = { NEW: 0, REPLIED: 0, ARCHIVED: 0 }
      for (const total of totals) counts[total.status] = total._count._all

      const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null

      return {
        items,
        nextCursor,
        counts,
      }
    },
  )

  // GET /admin/leads/:id
  app.get(
    '/admin/leads/:id',
    { preHandler: [app.requireRole(Role.STAFF)] },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params)

      const lead = await app.prisma.lead.findUnique({
        where: { id },
        include: {
          repliedBy: { select: { id: true, name: true, email: true } },
        },
      })

      if (!lead) throw new NotFoundError('Lead')

      return {
        lead: {
          id: lead.id,
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          vehicle: lead.vehicle,
          year: lead.year,
          message: lead.message,
          source: lead.source,
          status: lead.status,
          replyMessage: lead.replyMessage,
          repliedAt: lead.repliedAt?.toISOString() ?? null,
          repliedBy: lead.repliedBy
            ? { name: lead.repliedBy.name, email: lead.repliedBy.email }
            : null,
          createdAt: lead.createdAt.toISOString(),
        },
      }
    },
  )

  // POST /admin/leads/:id/reply
  app.post(
    '/admin/leads/:id/reply',
    { preHandler: [app.requireRole(Role.STAFF)] },
    async (request) => {
      const staff = request.user
      if (!staff) throw new UnauthorizedError()

      const { id } = idParamsSchema.parse(request.params)
      const { message } = replyToLeadSchema.parse(request.body)

      const updated = await app.prisma.$transaction(async (tx) => {
        const result = await tx.lead.updateMany({
          where: { id, status: LeadStatus.NEW },
          data: {
            status: LeadStatus.REPLIED,
            replyMessage: message,
            repliedAt: new Date(),
            repliedByUserId: staff.id,
          },
        })
        const lead = await tx.lead.findUnique({
          where: { id },
          select: { id: true, email: true, name: true, status: true, replyMessage: true, repliedAt: true },
        })
        if (!lead) throw new NotFoundError('Lead')
        if (!result.count) {
          throw new BusinessError('LEAD_ALREADY_REPLIED', 'Esse lead já foi respondido ou arquivado.')
        }

        await saveEmail(tx, `lead-response-${id}`, {
          kind: 'leadResponse',
          to: lead.email,
          props: { recipientName: lead.name, message },
        })
        return lead
      })

      return {
        lead: {
          id: updated.id,
          status: updated.status,
          replyMessage: updated.replyMessage,
          repliedAt: updated.repliedAt?.toISOString() ?? null,
        },
      }
    },
  )

  // POST /admin/leads/:id/archive
  app.post(
    '/admin/leads/:id/archive',
    { preHandler: [app.requireRole(Role.STAFF)] },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params)

      const result = await app.prisma.lead.updateMany({
        where: { id, status: LeadStatus.NEW },
        data: { status: LeadStatus.ARCHIVED },
      })
      if (!result.count) {
        const existing = await app.prisma.lead.findUnique({ where: { id }, select: { id: true } })
        if (!existing) throw new NotFoundError('Lead')
        throw new BusinessError('INVALID_TRANSITION', 'Só leads novos podem ser arquivados.')
      }

      return { lead: { id, status: LeadStatus.ARCHIVED } }
    },
  )
}
