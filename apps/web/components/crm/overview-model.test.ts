import { describe, expect, it } from 'vitest'
import { accumulated, comparison } from './overview-model'

describe('Evolução comercial', () => {
  it('acumula os dois períodos em centavos, inclusive em dias sem venda', () => {
    const zero = { leads: 0, quotes: 0, won: 0, amount: 0 }
    const series = [
      {
        day: '2026-12-01',
        previousDay: '2026-11-29',
        current: { ...zero, amount: 103 },
        previous: zero,
      },
      {
        day: '2026-12-02',
        previousDay: '2026-11-30',
        current: zero,
        previous: { ...zero, amount: 202 },
      },
    ]
    expect(accumulated(series, 'amount').at(-1)).toMatchObject({ current: 103, previous: 202 })
    expect(series[1]!.current).toEqual(zero)
  })
  it('não atribui crescimento percentual quando não há base', () => {
    expect(comparison(3, 0)).toBe('Sem base anterior')
    expect(comparison(0, 0)).toBe('Sem variação')
    expect(comparison(0, 7)).toBe('↓ 100%')
    expect(comparison(9, 8)).toBe('↑ 12,5%')
  })
})
