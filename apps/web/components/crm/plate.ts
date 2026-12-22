import { normalizePlate } from '@tpc/lib/formatters'

export function formatCrmPlate(value: string) {
  const plate = normalizePlate(value)
  // O quinto caractere distingue a placa antiga da Mercosul.
  return plate.replace(/^([A-Z]{3})(?=\d{2})/, '$1-')
}

export function maskCrmPlate(field: HTMLInputElement) {
  const raw = field.value
  const formatted = formatCrmPlate(raw)
  if (raw !== formatted) {
    const before = normalizePlate(raw.slice(0, field.selectionStart ?? raw.length)).length
    const cursor = before + (before > 3 && formatted[3] === '-' ? 1 : 0)
    field.value = formatted
    field.setSelectionRange(cursor, cursor)
  }
  field.setCustomValidity(
    field.validity.patternMismatch ? 'Use ABC-1234 ou ABC1D23, ou deixe a placa em branco.' : '',
  )
}
