import { createHash, timingSafeEqual } from 'node:crypto'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

import { Prisma } from '@tpc/db'
import { createLeadSchema } from '@tpc/lib/validators'

import { siteUrl } from '../emails/jobs.js'
import { saveEmail } from '../emails/outbox.js'
import { env } from '../lib/env.js'
import { ConflictError, UnauthorizedError } from '../lib/errors.js'

const idempotencySchema = z.string().trim().min(1).max(140).optional()

const selection = {
  id: true, name: true, email: true, phone: true, vehicle: true, year: true, message: true,
} as const

const digest = (value: string) => createHash('sha256').update(value).digest()

export const leadsRoutes: FastifyPluginAsync = async (app) => {
  app.post('/leads', {
    bodyLimit: 32_768,
    onRequest: async (request) => {
      const token = request.headers['x-lead-token']
      if (!env.LEADS_INGEST_TOKEN || typeof token !== 'string' ||
          !timingSafeEqual(digest(token), digest(env.LEADS_INGEST_TOKEN))) {
        throw new UnauthorizedError('Token de integração inválido.')
      }
    },
  }, async (request, reply) => {
    const body = createLeadSchema.parse(request.body)
    const idempotencyKey = idempotencySchema.parse(request.headers['idempotency-key'])
    const fields = {
      name: body.name,
      email: body.email,
      phone: body.phone || null,
      vehicle: body.vehicle || null,
      year: body.year || null,
      message: body.message ?? '',
    }

    // A mesma verificação vale quando outra instância vence a corrida pelo índice único.
    const findReplay = async (key: string) => {
      const existing = await app.prisma.lead.findUnique({
        where: { idempotencyKey: key }, select: selection,
      })
      if (!existing) return null
      for (const field of Object.keys(fields) as (keyof typeof fields)[]) {
        if (existing[field] !== fields[field]) {
          throw new ConflictError('LEAD_KEY_REUSED', 'Esta tentativa pertence a outra solicitação.')
        }
      }
      return { ok: true, leadId: existing.id, idempotent: true }
    }
    if (idempotencyKey) {
      const existing = await findReplay(idempotencyKey)
      if (existing) return existing
    }

    try {
      const lead = await app.prisma.$transaction(async (tx) => {
        const entry = await tx.lead.create({
          data: {
            ...fields,
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'] ?? null,
            idempotencyKey,
          },
        })
        if (env.ADMIN_EMAIL) {
          await saveEmail(tx, `lead-created-${entry.id}`, {
            kind: 'leadAdminNotification',
            to: env.ADMIN_EMAIL,
            props: {
              name: entry.name,
              email: entry.email,
              phone: entry.phone,
              vehicle: entry.vehicle,
              year: entry.year,
              message: entry.message,
              adminUrl: `${siteUrl().replace(/\/$/, '')}/admin/leads/${entry.id}`,
            },
          })
        }
        return entry
      })
      return reply.code(201).send({ ok: true, leadId: lead.id })
    } catch (err) {
      if (idempotencyKey && err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const winner = await findReplay(idempotencyKey)
        if (winner) return winner
      }
      throw err
    }
  })
}
