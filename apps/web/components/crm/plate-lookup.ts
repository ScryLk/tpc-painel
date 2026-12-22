import type { VehicleDraft } from './sales-model'
import { formatCrmPhone } from './phone'
import { formatCrmPlate } from './plate'

export type Match = {
  source: 'Garagem' | 'CRM'
  client: string
  email: string | null
  phone: string | null
  plate?: string | null
  brand: string | null
  model: string | null
  year: number | null
}
export type Lookup = { matches: Match[]; truncated: boolean }
export type Draft = {
  client: string
  email: string
  phone: string
  plate: string
  vehicle: VehicleDraft
}

export function fromMatch(match: Match): Partial<Draft> {
  const { brand, model, year } = match
  return {
    client: match.client,
    email: match.email ?? '',
    phone: formatCrmPhone(match.phone) || '+55 ',
    ...(match.plate !== undefined ? { plate: formatCrmPlate(match.plate ?? '') } : {}),
    ...(brand && model && year ? { vehicle: { brand, model, year: String(year) } } : {}),
  }
}

function differs(a: string, b: string) {
  return !!a.trim() && a.trim().toLowerCase() !== b.trim().toLowerCase()
}

export function canFill(current: Draft, next: Partial<Draft>) {
  return !(
    differs(current.client, next.client ?? '') ||
    differs(current.email, next.email ?? '') ||
    (current.phone.trim() !== '+55' && differs(current.phone, next.phone ?? '')) ||
    (next.plate !== undefined && differs(current.plate, next.plate)) ||
    (next.vehicle &&
      (differs(current.vehicle.brand, next.vehicle.brand) ||
        differs(current.vehicle.model, next.vehicle.model) ||
        differs(current.vehicle.year, next.vehicle.year)))
  )
}

export function autoFill(current: Draft, result: Lookup) {
  const [match] = result.matches
  if (!match || result.truncated || result.matches.length !== 1) return
  const data = fromMatch(match)
  if (canFill(current, data)) return data
}

// Telefones e e-mails podem ser compartilhados. Não misture contatos de pessoas diferentes.
export function sharedContact(
  current: Draft,
  { matches, truncated }: Lookup,
  kind: 'phone' | 'email' = 'phone',
) {
  const first = matches[0]
  if (!first || truncated || matches.length < 2 || current.plate) return
  const { client, email } = first
  if (matches.some((m) => differs(m.client, client) || m.email !== email)) return
  if (differs(current.client, client) || differs(current.email, email ?? '')) return
  if (kind === 'email') {
    const phone = formatCrmPhone(first.phone)
    if (matches.some((m) => formatCrmPhone(m.phone) !== phone)) return
    if (current.phone.trim() !== '+55' && differs(current.phone, phone)) return
    return { client, phone: phone || '+55 ' }
  }
  return { client, email: email ?? '' }
}
