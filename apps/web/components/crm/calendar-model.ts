export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

export function formatMonthTitle(month: string) {
  const [year, m] = month.split('-').map(Number)
  return new Date(year!, m! - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    .replace(/^./, (c) => c.toUpperCase())
}

export function shiftMonth(month: string, delta: number) {
  const [year, m] = month.split('-').map(Number)
  const date = new Date(year!, m! - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

export function monthCells(month: string) {
  const [year, m] = month.split('-').map(Number)
  const first = new Date(year!, m! - 1, 1).getDay()
  const count = new Date(year!, m!, 0).getDate()
  const cells: Array<{ day: string | null; num: number }> = []
  for (let i = 0; i < first; i++) cells.push({ day: null, num: 0 })
  for (let num = 1; num <= count; num++) {
    cells.push({ day: `${month}-${String(num).padStart(2, '0')}`, num })
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, num: 0 })
  return cells
}

export function maskDate(raw: string) {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
}

export function displayDate(day: string) {
  return day.split('-').reverse().join('/')
}

export function parseDate(text: string) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(text)) return ''
  const [d, m, y] = text.split('/').map(Number)
  if (!y || y < 1000 || !m || !d) return ''
  const date = new Date(y, m - 1, d)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return ''
  return text.split('/').reverse().join('-')
}
