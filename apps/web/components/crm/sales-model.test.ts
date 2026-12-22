import { describe, expect, it } from 'vitest'
import { orderedQueue, validVehicle, type Deal } from './sales-model'

function visit(id: string, hour: number, priority = false, started = false): Deal {
  return {
    id,
    appointment: {
      arrivedAt: hour ? new Date(hour * 3600000).toISOString() : null,
      priorityReason: priority ? 'Encaixe' : null,
      startedAt: started ? '10:00' : null,
    },
  } as Deal
}
const items = [
  visit('A', 8),
  visit('B', 10, true),
  visit('C', 9, true),
  visit('D', 0, true),
  visit('E', 7, false, true),
]
describe('Agenda flexível da oficina', () => {
  it('ordena por chegada e exclui previstos e atendimentos iniciados', () => {
    expect(orderedQueue(items, false).map((d) => d.id)).toEqual(['A', 'C', 'B'])
  })
  it('prioriza os encaixes e respeita a chegada em caso de empate', () => {
    expect(orderedQueue(items, true).map((d) => d.id)).toEqual(['C', 'B', 'A'])
    expect(orderedQueue(items, false).map((d) => d.id)).toEqual(['A', 'C', 'B'])
  })
})

describe('Confirmação de veículo no CRM', () => {
  const vehicle = { brand: 'Subaru', model: 'WRX', year: '2020' }
  it('permite um veículo de fora do catálogo', () => {
    expect(validVehicle(vehicle)).toBe(true)
  })
  it.each([
    { brand: '  ' },
    { model: '' },
    { model: 'A'.repeat(61) },
    { year: '' },
    { year: '1979' },
    { year: '2020.5' },
    { year: String(new Date().getFullYear() + 2) },
  ])('bloqueia a confirmação de %j', (fields) => {
    expect(validVehicle({ ...vehicle, ...fields })).toBe(false)
  })
})
