export const crmLossLabels = {
  PRICE: 'Preço',
  DEADLINE: 'Prazo',
  NO_SLOT: 'Falta de vaga',
  COMPETITOR: 'Concorrência',
  WITHDRAWAL: 'Desistência',
  OTHER: 'Outro',
  LEGACY: 'Motivo anterior a classificar',
} as const

export type CrmLossReason = keyof typeof crmLossLabels
export type CrmQuoteState = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'SUPERSEDED' | 'REVIEW'
export type CrmQuoteStatus = CrmQuoteState | 'EXPIRED'

export const crmQuoteLabels: Record<CrmQuoteStatus, string> = {
  DRAFT: 'Rascunho',
  SENT: 'Aguardando cliente',
  ACCEPTED: 'Aceite confirmado',
  DECLINED: 'Recusado pelo cliente',
  SUPERSEDED: 'Substituído',
  REVIEW: 'A conferir',
  EXPIRED: 'Vencido',
}

export function crmQuoteStatus(quote: { state: CrmQuoteState; validUntil: string | null }, day: string): CrmQuoteStatus {
  if ((quote.state === 'DRAFT' || quote.state === 'SENT') && quote.validUntil && quote.validUntil < day) return 'EXPIRED'
  return quote.state
}

export function crmQuoteReleased(quote: {
  approval: string
  discountCents: number
  special: boolean
  decidedAt: string | Date | null
  decisionById?: string | null
  decisionBy?: { id: string } | null
}) {
  if (quote.approval === 'STANDARD') return !quote.special && quote.discountCents === 0
  return (quote.approval === 'DIRECT' || quote.approval === 'REPORTED') && !!quote.decidedAt && !!(quote.decisionById || quote.decisionBy?.id)
}
