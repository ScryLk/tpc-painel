// DDD 55 também é local. Só retire o DDI sem "+" de um número completo.
export function formatCrmPhone(value: string | null | undefined) {
  const raw = value?.trim().replace(/^\+55\s*(?=\+)/, '') ?? ''
  if (raw.startsWith('+') && !raw.startsWith('+55')) return raw
  const digits = raw.replace(/^\+55/, '').replace(/\D/g, '')
  const local = /^55\d{10,11}$/.test(digits) ? digits.slice(2) : digits
  if (!local) return ''
  if (local.length > 11) return raw
  const ddd = local.slice(0, 2)
  const number = local.slice(2)
  const split = number.length === 9 || number.startsWith('9') ? 5 : 4
  const prefix = '+55 (' + ddd
  if (!number) return prefix
  return (
    prefix +
    ') ' +
    (number.length > split ? number.slice(0, split) + '-' + number.slice(split) : number)
  )
}

export function maskCrmPhone(field: HTMLInputElement) {
  const raw = field.value
  const cursor = field.selectionStart ?? raw.length
  const formatted = formatCrmPhone(raw) || '+55 '
  if (raw === formatted) return
  // Preserva o cursor ao corrigir um dígito no meio do número.
  const remaining = raw.slice(cursor).replace(/\D/g, '').length
  field.value = formatted
  let pos = formatted.length
  for (let n = 0; n < remaining && pos > 0;) {
    if (/\d/.test(formatted[--pos]!)) n++
  }
  while (pos > 4 && /\D/.test(formatted[pos - 1]!)) pos--
  field.setSelectionRange(pos, pos)
}
