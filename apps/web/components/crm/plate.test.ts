import { describe, expect, it } from 'vitest'
import { formatCrmPlate } from './plate'

describe('Placa opcional no CRM', () => {
  it.each([
    ['', ''],
    ['abc1', 'ABC1'],
    ['abc12', 'ABC-12'],
    ['abc1234', 'ABC-1234'],
    ['ABC-1234', 'ABC-1234'],
    ['abc-1d23', 'ABC1D23'],
    ['abc 1d 23', 'ABC1D23'],
    ['ABC1D23', 'ABC1D23'],
    ['abc12345', 'ABC-12345'],
  ])('formata "%s" sem truncar a entrada', (value, expected) => {
    expect(formatCrmPlate(value)).toBe(expected)
  })
})
