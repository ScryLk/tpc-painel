import { describe, expect, it } from 'vitest'
import { autoFill, sharedContact, type Match } from './plate-lookup'

const match: Match = {
  source: 'Garagem',
  client: 'Cliente QA',
  email: 'cliente@example.invalid',
  phone: '55900000000',
  brand: 'Toyota',
  model: 'Hilux',
  year: 2021,
}
const empty = {
  plate: '',
  client: '',
  email: '',
  phone: '+55 ',
  vehicle: { brand: '', model: '', year: '' },
}
const result = { matches: [match], truncated: false }

describe('Consulta de placa no CRM', () => {
  it('preenche os campos de cliente e veículo com o telefone formatado', () => {
    expect(autoFill(empty, result)).toEqual({
      client: match.client,
      email: match.email,
      phone: '+55 (55) 90000-0000',
      vehicle: { brand: 'Toyota', model: 'Hilux', year: '2021' },
    })
  })
  it('aceita cadastro do CRM fora do catálogo sem contatos opcionais', () => {
    const other = {
      ...match,
      source: 'CRM' as const,
      brand: 'Subaru',
      model: 'WRX',
      email: null,
      phone: null,
    }
    expect(autoFill(empty, { ...result, matches: [other] })).toMatchObject({
      phone: '+55 ',
      email: '',
      vehicle: { brand: 'Subaru', model: 'WRX' },
    })
  })
  it('evita escolha automática se a busca estiver vazia, limitada ou ambígua', () => {
    expect(autoFill(empty, { matches: [], truncated: false })).toBeUndefined()
    expect(autoFill(empty, { ...result, truncated: true })).toBeUndefined()
    expect(
      autoFill(empty, { matches: [match, { ...match, client: 'Outro' }], truncated: false }),
    ).toBeUndefined()
  })
  it.each([
    { client: 'Outro cliente' },
    { email: 'outro@example.invalid' },
    { phone: '+55 (11) 98888-8888' },
    { vehicle: { ...empty.vehicle, brand: 'Ford' } },
    { vehicle: { ...empty.vehicle, year: '2017' } },
  ])('preserva dados divergentes de lead ou digitados na consulta (%j)', (values) => {
    expect(autoFill({ ...empty, ...values }, result)).toBeUndefined()
  })
})

describe('Seleção de veículos por telefone', () => {
  const first = { ...match, plate: 'AAA1234' }
  const second = { ...match, plate: 'AAA1A23' }
  const list = { matches: [first, second], truncated: false }
  it('mostra as placas sem escolher o primeiro carro', () => {
    expect(autoFill(empty, list)).toBeUndefined()
    expect(sharedContact(empty, list)).toEqual({ client: match.client, email: match.email })
    expect(autoFill(empty, { ...result, matches: [first] })?.plate).toBe('AAA-1234')
    expect(autoFill(empty, { ...result, matches: [second] })?.plate).toBe('AAA1A23')
  })
  it('evita cruzar o telefone com outra placa ou com um homônimo', () => {
    expect(
      autoFill({ ...empty, plate: 'BBB-5555' }, { ...result, matches: [first] }),
    ).toBeUndefined()
    expect(sharedContact(empty, { ...list, truncated: true })).toBeUndefined()
    expect(
      sharedContact(empty, {
        ...list,
        matches: [first, { ...second, email: 'outro@example.invalid' }],
      }),
    ).toBeUndefined()
  })
})

describe('Seleção de veículos por e-mail', () => {
  const current = { ...empty, email: 'CLIENTE@example.invalid' }
  const first = { ...match, plate: 'AAA1234' }
  const second = { ...match, phone: '+55 (55) 90000-0000', plate: 'AAA1A23' }
  const list = { matches: [first, second], truncated: false }
  it('preenche o cadastro único e a placa sem diferenciar maiúsculas', () => {
    expect(autoFill(current, { ...result, matches: [first] })).toMatchObject({
      plate: 'AAA-1234',
      phone: '+55 (55) 90000-0000',
      client: match.client,
    })
  })
  it('antecipa só os contatos comuns ao encontrar dois veículos', () => {
    expect(autoFill(current, list)).toBeUndefined()
    expect(sharedContact(current, list, 'email')).toEqual({
      client: match.client,
      phone: '+55 (55) 90000-0000',
    })
  })
  it('preserva o telefone digitado e exige escolha para e-mail compartilhado', () => {
    const other = { ...current, phone: '+55 (11) 91234-1234' }
    expect(autoFill(other, result)).toBeUndefined()
    expect(sharedContact(other, list, 'email')).toBeUndefined()
    for (const conflict of [{ client: 'Outro cliente' }, { phone: '11912345678' }]) {
      expect(
        sharedContact(current, { ...list, matches: [first, { ...second, ...conflict }] }, 'email'),
      ).toBeUndefined()
    }
  })
})
