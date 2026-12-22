import type { CrmOverview, Metric } from '@tpc/lib/business'
import { money } from './sales-model'

export const metrics = {
  leads: { title: 'Novos leads', icon: 'inbox', description: 'Contatos recebidos no período.' },
  quotes: {
    title: 'Orçamentos',
    icon: 'document',
    description: 'Primeiro orçamento de cada oportunidade.',
  },
  won: {
    title: 'Vendas com aceite',
    icon: 'check',
    description: 'Oportunidades com aceite registrado no período.',
  },
  amount: {
    title: 'Valor aceito',
    icon: 'money',
    description: 'Valor aceito após descontos, independentemente do pagamento.',
  },
} as const

export const shortDate = (date: string) => date.slice(8) + '/' + date.slice(5, 7)
export const display = (key: Metric, value: number) =>
  key === 'amount' ? money(value) : value.toLocaleString('pt-BR')

export function accumulated(series: CrmOverview['series'], key: Metric) {
  let current = 0,
    previous = 0
  return series.map((row) => {
    current += row.current[key]
    previous += row.previous[key]
    return { day: row.day, previousDay: row.previousDay, current, previous }
  })
}

export function comparison(current: number, previous: number) {
  if (current === previous) return 'Sem variação'
  if (!previous) return 'Sem base anterior'
  const change = Math.abs(((current - previous) / previous) * 100)
  return (
    (current > previous ? '↑ ' : '↓ ') +
    (change < 0.1 ? '<0,1' : change.toLocaleString('pt-BR', { maximumFractionDigits: 1 })) +
    '%'
  )
}
