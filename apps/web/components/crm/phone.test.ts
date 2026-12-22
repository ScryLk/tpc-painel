import { crmPhoneKey } from '@tpc/lib/formatters'
import { describe, expect, it } from 'vitest'
import { formatCrmPhone } from './phone'

describe('Telefone do CRM', () => {
  it.each([
    ['55999572035', '+55 (55) 99957-2035'],
    ['(55) 3333-4444', '+55 (55) 3333-4444'],
    ['5555999572035', '+55 (55) 99957-2035'],
    ['+55 (11) 90000-0000', '+55 (11) 90000-0000'],
    ['+55 +55 55 99957 2035', '+55 (55) 99957-2035'],
    ['+54 11 2345-6789', '+54 11 2345-6789'],
    ['+55 5555999572035', '+55 (55) 99957-2035'],
    ['+55 ', ''],
    [null, ''],
  ])('formata %s sem duplicar o DDI', (value, expected) => {
    expect(formatCrmPhone(value)).toBe(expected)
  })
})

describe('Busca por telefone', () => {
  it.each([
    ['55912345678', '+5555912345678'],
    ['5555912345678', '+5555912345678'],
    ['+55 (55) 91234-5678', '+5555912345678'],
    ['(11) 3333-4444', '+551133334444'],
    ['+54 11 2345-6789', '+541123456789'],
    ['+55 (55) 91234-567', ''],
    ['+55', ''],
    ['', ''],
  ])('normaliza %s sem consultar o celular incompleto', (value, expected) => {
    expect(crmPhoneKey(value)).toBe(expected)
  })
})
