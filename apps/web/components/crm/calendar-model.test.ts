import { describe, expect, it } from 'vitest'
import { displayDate, maskDate, monthCells, parseDate, shiftMonth } from './calendar-model'

describe('datas do CRM', () => {
  it('formata a data de entrada e preserva o valor ISO enviado à API', () => {
    expect(maskDate('21122026')).toBe('21/12/2026')
    expect(parseDate(displayDate('2026-12-21'))).toBe('2026-12-21')
  })

  it('rejeita datas incompletas e dias que não existem no calendário', () => {
    expect(parseDate('21/12')).toBe('')
    expect(parseDate('31/04/2026')).toBe('')
    expect(parseDate('29/02/2026')).toBe('')
    expect(parseDate('29/02/2028')).toBe('2028-02-29')
  })

  it('mantém as semanas completas e navega corretamente entre os anos', () => {
    const cells = monthCells('2028-02')
    expect(cells.length % 7).toBe(0)
    expect(cells.filter((cell) => cell.day)).toHaveLength(29)
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })
})
