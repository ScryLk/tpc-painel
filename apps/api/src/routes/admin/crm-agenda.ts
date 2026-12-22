import { Prisma } from '@tpc/db'
import { DEFAULT_CRM_DURATION } from '@tpc/lib/business'
import { BusinessError, ConflictError } from '../../lib/errors.js'
import { z } from 'zod'

export const bookingTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
export const bookingDuration = z.number().int().min(15).max(720)
export const bookingStatus = z.enum(['PENDING', 'CONFIRMED'])
const timezone = 'America/Sao_Paulo'
export const workshopDay = () => new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(new Date())
export const workshopTime = () => new Intl.DateTimeFormat('sv-SE', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date())
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
const label = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

type Db = Prisma.TransactionClient
type Slot = { dealId?: string; day: string; time: string | null; durationMinutes: number; technicianId: string | null }

async function occupied(db: Db, slot: Slot) {
  const rows = await db.crmAppointment.findMany({
    where: { day: slot.day, status: { not: 'CANCELLED' }, completedAt: null, time: { not: null },
      ...(slot.dealId ? { dealId: { not: slot.dealId } } : {}),
      ...(slot.technicianId ? { OR: [{ technicianId: slot.technicianId }, { technicianId: null }] } : {}),
      deal: { modality: 'WORKSHOP' },
    },
    select: { time: true, durationMinutes: true },
  })
  return rows.map(row => ({ start: minutes(row.time!), end: minutes(row.time!) + (row.durationMinutes ?? DEFAULT_CRM_DURATION) }))
}

function fits(start: number, duration: number, blocks: { start: number; end: number }[]) {
  return start + duration <= 1440 && !blocks.some(block => start < block.end && block.start < start + duration)
}

export async function lockAndCheckBooking(db: Db, slot: Slot, requireFutureTime = false) {
  if (!slot.time) return
  const start = minutes(slot.time)
  if (start + slot.durationMinutes > 1440) throw new BusinessError('CRM_BOOKING_DURATION', 'A duração precisa caber no dia escolhido.')
  if (requireFutureTime && slot.day === workshopDay() && slot.time < workshopTime()) throw new BusinessError('CRM_BOOKING_PAST', 'Escolha um horário a partir de agora ou uma visita sem horário fixo.')
  // Todas as reservas de horário do CRM usam a mesma trava por dia, inclusive
  // quando não há técnico definido. A segunda transação consulta após o commit.
  await db.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext('tpc-crm-agenda'), hashtext(${slot.day}))::text`)
  if (!fits(start, slot.durationMinutes, await occupied(db, slot))) {
    throw new ConflictError('CRM_SLOT_TAKEN', 'Este horário foi ocupado. Selecione outro horário disponível.')
  }
}

export async function workshopAvailability(db: Db, slot: Slot) {
  const [blocks, requests] = await Promise.all([
    occupied(db, slot),
    db.solicitacao.groupBy({ by: ['slot'], where: {
      scheduledDate: { gte: new Date(slot.day + 'T00:00:00Z'), lte: new Date(slot.day + 'T23:59:59.999Z') },
      status: { notIn: ['CANCELADA', 'CONCLUIDA'] },
    }, _count: { _all: true } }),
  ])
  const earliest = slot.day === workshopDay() ? minutes(workshopTime()) : 0
  const candidates = Array.from({ length: 20 }, (_, index) => 480 + index * 30)
    .filter(start => start >= earliest && ((start < 720 && start + slot.durationMinutes <= 720) || (start >= 780 && start + slot.durationMinutes <= 1080)))
  return {
    day: slot.day,
    available: candidates.filter(start => fits(start, slot.durationMinutes, blocks)).map(label),
    occupied: candidates.filter(start => !fits(start, slot.durationMinutes, blocks)).map(label),
    pointsRequests: { morning: requests.find(r => r.slot === 'MANHA')?._count._all ?? 0, afternoon: requests.find(r => r.slot === 'TARDE')?._count._all ?? 0 },
  }
}
