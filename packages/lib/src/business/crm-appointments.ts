import { crmQuoteReleased } from './crm-quotes'

export const crmModalityLabels = { WORKSHOP: 'Presencial', FILE: 'Por arquivo' } as const
export type CrmModality = keyof typeof crmModalityLabels
export const crmFileLabels = { WAITING_FILE: 'Aguardando arquivo', RECEIVED: 'Arquivo recebido', ANALYSIS: 'Em análise', DELIVERED: 'Arquivo entregue' } as const
export type CrmFileStatus = keyof typeof crmFileLabels
export const fileProgress: CrmFileStatus[] = ['WAITING_FILE', 'RECEIVED', 'ANALYSIS', 'DELIVERED']
export const crmReservationLabels = { PENDING: 'Em confirmação', CONFIRMED: 'Confirmada', CANCELLED: 'Cancelada' } as const
export type CrmReservationStatus = keyof typeof crmReservationLabels
export const DEFAULT_CRM_DURATION = 60

export function canBookWorkshop(deal: {
  stage: string
  modality: CrmModality
  bookingInterest: boolean
  quotes: ({ state: string; acceptedAt: string | Date | null } & Parameters<typeof crmQuoteReleased>[0])[]
  appointment: { status: CrmReservationStatus; completedAt: string | Date | null } | null
}) {
  const quote = deal.quotes[0]
  return deal.modality === 'WORKSHOP' && deal.stage === 'WON' && deal.bookingInterest && !!quote &&
    quote.state === 'ACCEPTED' && !!quote.acceptedAt && crmQuoteReleased(quote) &&
    (!deal.appointment || deal.appointment.status === 'CANCELLED')
}
