import { crmQuoteReleased, type CrmLossReason, type CrmQuoteState, type CrmModality, type CrmFileStatus, type CrmReservationStatus, type CrmConversationSummary } from '@tpc/lib/business'

export type VehicleDraft = { brand: string; model: string; year: string }

export function validVehicle({ brand, model, year }: VehicleDraft) {
  return (
    [brand, model].every((value) => value.trim().length >= 2 && value.trim().length <= 60) &&
    /^\d{4}$/.test(year) &&
    Number(year) >= 1980 &&
    Number(year) <= new Date().getFullYear() + 1
  )
}

export const stages = {
  QUALIFY: 'Qualificação',
  EVALUATE: 'Avaliação técnica',
  QUOTE: 'Orçamentos',
  SENT: 'Orçamento enviado',
  NEGOTIATE: 'Negociação',
  WON: 'Ganho',
  LOST: 'Perdido',
}
export const approvals = {
  STANDARD: 'Liberado sem exceções',
  PENDING: 'Aguardando aprovação',
  DIRECT: 'Aprovado',
  REPORTED: 'Autorização externa registrada',
  REJECTED: 'Recusado',
}
export const deliveries = {
  QUEUED: 'Na fila',
  SENDING: 'Em processamento',
  ACCEPTED: 'Aceito pelo WhatsApp',
  UNKNOWN: 'Resultado incerto. Confira antes de reenviar.',
  FAILED: 'Falha no aviso. Informe o responsável pela aprovação diretamente.',
}
export type Person = { id: string; name: string }
export type Team = {
  people: Person[]
  me: string
  admin: boolean
  secretaryIds: string[]
  thomasId: string | null
  alertReady: boolean
  today: string
  revision: number
}
export type Quote = {
  id: string
  revision: number
  scope: string
  priceCents: number
  discountCents: number
  special: boolean
  approval: keyof typeof approvals
  state: CrmQuoteState
  validUntil: string | null
  sentAt: string | null
  acceptedAt: string | null
  declinedAt: string | null
  declineReason: string | null
  supersededAt: string | null
  author: Person
  decisionBy: Person | null
  justification: string | null
  decidedAt: string | null
  alert: { state: keyof typeof deliveries } | null
}
export function quoteApprovalLabel(quote: Quote) {
  if (['STANDARD', 'DIRECT', 'REPORTED'].includes(quote.approval) && !crmQuoteReleased(quote)) return 'A conferir'
  return approvals[quote.approval]
}

export type Visit = {
  quoteId: string | null
  status: CrmReservationStatus
  durationMinutes: number | null
  cancelledAt: string | null
  cancelReason: string | null
  day: string
  time: string | null
  arrivedAt: string | null
  priorityReason: string | null
  startedAt: string | null
  completedAt: string | null
  completionTags?: string[]
  completionNote?: string | null
  technician: Person | null
}
export function visitLabel(visit: Visit | null) {
  if (!visit) return 'Sem reserva'
  if (visit.status === 'CANCELLED') return 'Visita cancelada'
  if (visit.status === 'PENDING') return 'Em confirmação · ' + dateLabel(visit.day)
  if (visit.completedAt) return 'Concluída'
  if (visit.startedAt) return 'Em atendimento'
  if (visit.arrivedAt) return 'Na fila da oficina'
  return 'Confirmada · ' + dateLabel(visit.day)
}

export type LossEvent = { lossReason: CrmLossReason | null; lossDetail: string | null }
export const COMPLETION_TAGS = [
  'Dentro do previsto',
  'ECU em bancada/Boot',
  'Falha mecânica prévia',
  'Retrabalho dinamômetro',
  'Diagnóstico estendido',
  'Aguardando peça',
] as const
export const durationLabel = (startedAt: string | null, completedAt: string | null) => {
  if (!startedAt || !completedAt) return null
  const mins = Math.max(
    1,
    Math.round((new Date(completedAt).getTime() - new Date(startedAt).getTime()) / 60000),
  )
  return mins >= 60
    ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}min` : ''}`
    : `${mins}min`
}
export const dealProtocol = (number: number | undefined) => number == null ? '—' : 'TPC-' + String(number).padStart(6, '0')

export type CrmTask = {
  id: string
  title: string
  dueAt: string
  originalDueAt: string
  revision: number
}
export type Deal = {
  conversation?: CrmConversationSummary
  id: string
  number: number
  client: string
  vehicle: string
  brand: string | null
  model: string | null
  year: number | null
  plate: string | null
  email: string | null
  phone: string | null
  service: string
  notes: string
  stage: keyof typeof stages
  modality: CrmModality
  fileStatus: CrmFileStatus | null
  bookingInterest: boolean
  assignee: Person | null
  tasks?: CrmTask[]
  owner: Person
  quotes: Quote[]
  events?: LossEvent[]
  appointment: Visit | null
  version: number
}
export type GarageContext = {
  user: { id: string; name: string; email: string } | null
  car: {
    id: string
    brand: string
    model: string
    year: number
    plate: string
    mapState: string
    mileage: number | null
    ecuModel: string | null
    engineCode: string | null
    modificationsCount: number
  } | null
}
export type Detail = Omit<Deal, 'events'> & {
  events: (LossEvent & { version: number; actor: Person; createdAt: string; detail: string; action: string })[]
  garageContext?: GarageContext | null
}
export type AgendaMarkerColor = 'red' | 'yellow' | 'green' | 'blue' | 'purple'
export type AgendaMarker = {
  id: string
  day: string
  title: string
  color: AgendaMarkerColor
  note: string | null
  createdAt: string
}
export type AgendaMonthSummary = {
  month: string
  days: Record<
    string,
    {
      appointments: number
      requests: number
      markers: { id: string; title: string; color: string }[]
    }
  >
}
export type Agenda = {
  items: Deal[]
  priority: boolean
  requests: { protocol: string; service: { name: string }; slot: string; status: string }[]
  markers?: AgendaMarker[]
}
export const dateLabel = (day: string) => day.split('-').reverse().join('/')
export const clock = (v: string) =>
  new Date(v).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
  })
export const money = (value: number) =>
  (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
export function orderedQueue(items: Deal[], priority: boolean) {
  return items
    .filter((d) => d.appointment?.status !== 'CANCELLED' && d.appointment?.arrivedAt && !d.appointment.startedAt)
    .sort((a, b) => {
      const x = a.appointment!,
        y = b.appointment!
      return (
        (priority ? Number(!!y.priorityReason) - Number(!!x.priorityReason) : 0) ||
        x.arrivedAt!.localeCompare(y.arrivedAt!) ||
        a.id.localeCompare(b.id)
      )
    })
}
export const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-tpc-border-strong bg-tpc-elevated px-3 text-[13px] font-medium text-[#ddd] hover:bg-tpc-elevated-2 disabled:opacity-50'
export const primary =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#bf291f] px-4 text-[13px] font-semibold text-white hover:bg-[#d02b20] disabled:opacity-50'
export const input =
  'min-h-11 min-w-0 w-full rounded-lg border border-tpc-border-strong bg-[#121212] px-3 py-2 text-base text-tpc-text placeholder:text-[#999] focus:border-[#ccc] [color-scheme:dark] sm:text-sm'
