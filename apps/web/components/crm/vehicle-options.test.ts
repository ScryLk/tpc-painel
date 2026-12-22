import { describe, expect, it } from 'vitest'
import { currentVehicle, existingPlate, vehicleContacts } from './vehicle-options'
import { type Match, type Draft } from './plate-lookup'

const car: Match = {
  source: 'CRM',
  client: 'Cliente QA',
  phone: '51912345678',
  email: 'qa@example.invalid',
  plate: 'XYZ1234',
  brand: 'Honda',
  model: 'Civic',
  year: 2020,
}
const customer: Draft = {
  client: 'Cliente QA',
  phone: '+55 (51) 91234-5678',
  email: 'QA@example.invalid',
  plate: 'XYZ-1234',
  vehicle: { brand: 'Honda', model: 'Civic', year: '2020' },
}
const other = { ...car, phone: '+55 (51) 91234-5678', plate: 'XYZ1D23' }
const matches = [car, other]
describe('Veículos do cliente no modal', () => {
  it('recupera a opção pela placa entre veículos idênticos', () => {
    expect(currentVehicle(matches, customer)).toBe(car)
    expect(currentVehicle(matches, { ...customer, plate: 'XYZ1D23' })).toBe(other)
    expect(currentVehicle(matches, { ...customer, plate: '' })).toBeUndefined()
  })
  it('não seleciona o carro de outro cliente com telefone compartilhado', () => {
    const second = { ...customer, client: 'Outro cliente' }
    expect(currentVehicle(matches, second)).toBeUndefined()
    expect(vehicleContacts(matches).size).toBe(1)
    expect(vehicleContacts([...matches, { ...car, client: second.client }]).size).toBe(2)
  })
  it('evita repetir as placas da lista e aceita uma placa inédita ou em branco', () => {
    expect(existingPlate(matches, 'XYZ-1234')).toBe(true)
    expect(existingPlate(matches, 'XYZ1D23')).toBe(true)
    expect(existingPlate(matches, 'TPC-1234')).toBe(false)
    expect(existingPlate(matches, '')).toBe(false)
  })
})
