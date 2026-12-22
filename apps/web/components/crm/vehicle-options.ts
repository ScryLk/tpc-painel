import { formatCrmPhone } from './phone'
import { formatCrmPlate } from './plate'
import type { Draft, Match } from './plate-lookup'

export function contactKey(contact: Pick<Match, 'client' | 'email' | 'phone'>) {
  return JSON.stringify([
    contact.client.trim().toLowerCase(),
    contact.email?.trim().toLowerCase() || '',
    formatCrmPhone(contact.phone).trim(),
  ])
}

export function vehicleContacts(matches: Match[]) {
  return new Map(matches.map((item) => [contactKey(item), item]))
}

export function currentVehicle(matches: Match[], current: Draft) {
  const { brand, model, year } = current.vehicle
  return matches.find(
    (item) =>
      contactKey(item) === contactKey(current) &&
      item.brand === brand &&
      item.model === model &&
      String(item.year) === year &&
      formatCrmPlate(item.plate ?? '') === current.plate,
  )
}

export function existingPlate(matches: Match[], plate: string) {
  return !!plate && matches.some((item) => formatCrmPlate(item.plate ?? '') === plate)
}
