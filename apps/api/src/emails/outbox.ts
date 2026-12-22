import type { FastifyInstance } from 'fastify'

import type { Prisma } from '@tpc/db'

import { queueEmail, type EmailPayload } from './jobs.js'

export const saveEmail = (
  tx: Prisma.TransactionClient,
  id: string,
  payload: EmailPayload,
  userId?: string,
) => tx.emailOutbox.create({
  data: { id, userId, payload: payload as unknown as Prisma.InputJsonValue },
})

export async function relayEmails(app: FastifyInstance) {
  const pending = await app.prisma.emailOutbox.findMany({
    orderBy: { createdAt: 'asc' },
    take: 20,
  })

  for (const message of pending) {
    const consent = message.userId
      ? await app.prisma.consent.findUnique({ where: { userId: message.userId } })
      : null
    if (!consent || consent.transactionalEmail) {
      await queueEmail(message.payload as unknown as EmailPayload, message.id)
    }
    await app.prisma.emailOutbox.deleteMany({ where: { id: message.id } })
  }
}

export function startEmailRelay(app: FastifyInstance) {
  let running = false
  let active = Promise.resolve()
  const timer = setInterval(() => {
    if (running) return
    running = true
    active = relayEmails(app)
      .catch((err) => app.log.warn({ err }, 'email outbox relay failed; will retry'))
      .finally(() => { running = false })
  }, 5_000)
  timer.unref()

  return async () => {
    clearInterval(timer)
    await active
  }
}
