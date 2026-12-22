import type { LeadStatus } from '@tpc/lib/validators'

export interface LeadListItem {
  id: string
  name: string
  email: string
  phone: string | null
  vehicle: string | null
  year: string | null
  messagePreview: string
  status: LeadStatus
  createdAt: string
  repliedAt: string | null
}

export interface LeadDetail extends Omit<LeadListItem, 'messagePreview'> {
  message: string
  source: string
  replyMessage: string | null
  repliedBy: { name: string; email: string } | null
}

export interface LeadsResponse {
  items: LeadListItem[]
  nextCursor: string | null
  counts: Record<LeadStatus, number>
}

// O balcão e o servidor devem indicar o mesmo horário, inclusive no primeiro render.
const workshopClock = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'short',
  timeStyle: 'short',
})
export const formatLeadDate = (date: string) => workshopClock.format(new Date(date))

export function whatsappLink(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (/^(\d)\1+$/.test(digits)) return null
  if (
    /^55\d{10,11}$/.test(digits) ||
    (phone.startsWith('+') && !digits.startsWith('55') && /^[1-9]\d{6,14}$/.test(digits))
  )
    return 'https://wa.me/' + digits
  if (!phone.startsWith('+') && /^\d{10,11}$/.test(digits)) return 'https://wa.me/55' + digits
  return null
}

export const stages = [
  {
    id: 'NEW',
    label: 'Novos',
    color: '#ff695e',
    icon: 'inbox',
    empty: 'Nenhum lead novo',
    hint: 'Os contatos do site entram aqui.',
  },
  {
    id: 'REPLIED',
    label: 'Respondidos',
    color: '#65d8ab',
    icon: 'reply',
    empty: 'Nenhuma resposta',
    hint: 'Aqui ficam os leads com resposta registrada.',
  },
  {
    id: 'ARCHIVED',
    label: 'Arquivados',
    color: '#acafbb',
    icon: 'archive',
    empty: 'Arquivo vazio',
    hint: 'Leads arquivados continuam disponíveis aqui.',
  },
] as const

export type Stage = (typeof stages)[number]
export type Status = Stage['id']
export type Board = Record<Status, LeadsResponse | null>

export function leadsPath(status: Status, cursor?: string | null) {
  const params = new URLSearchParams({ status })
  if (cursor) params.set('cursor', cursor)
  return '/admin/leads?' + params.toString()
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function filterLeads(items: LeadListItem[], search: string) {
  const query = normalize(search)
  if (!query) return items
  const digits = query.replace(/\D/g, '')
  return items.filter(
    (lead) =>
      normalize([lead.name, lead.email, lead.vehicle, lead.year].join(' ')).includes(query) ||
      (digits && /^[+\d() .-]+$/.test(query) && lead.phone?.replace(/\D/g, '').includes(digits)),
  )
}

export function appendPage(previous: LeadsResponse, next: LeadsResponse) {
  const unique = new Map(previous.items.map((item) => [item.id, item]))
  for (const lead of next.items) unique.set(lead.id, lead)
  return { ...next, items: Array.from(unique.values()) }
}
