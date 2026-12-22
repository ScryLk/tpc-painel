import { Prisma } from '@tpc/db'
import { z } from 'zod'

export const taskSchedule = z
  .object({
    title: z.string().trim().min(3).max(160),
    day: z.string().date(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict()

type TaskSchedule = z.infer<typeof taskSchedule>
type Db = Prisma.TransactionClient
const displayDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
})
export const describeTask = (title: string, dueAt: Date) =>
  title + ' · ' + displayDate.format(dueAt)

export async function taskDueAt(db: Db, input: TaskSchedule) {
  const [row] = await db.$queryRaw<{ dueAt: Date }[]>(Prisma.sql`
    SELECT (${input.day}::date + ${input.time}::time) AT TIME ZONE 'America/Sao_Paulo' AS "dueAt"
  `)
  return row!.dueAt
}

export async function createTask(db: Db, dealId: string, input: TaskSchedule) {
  const dueAt = await taskDueAt(db, input)
  return db.crmTask.create({
    data: { dealId, title: input.title, dueAt, originalDueAt: dueAt },
  })
}

export function dueReminderWhere(actor: string, now = new Date()): Prisma.CrmTaskWhereInput {
  return {
    status: 'OPEN',
    dueAt: { lt: now },
    deal: { assigneeId: actor, stage: { notIn: ['WON', 'LOST'] } },
  }
}
