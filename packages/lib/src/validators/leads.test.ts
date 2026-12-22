import { describe, expect, it } from 'vitest'
import { createLeadSchema, replyToLeadSchema } from './leads'

const base = { name: "Ana D'Ávila", email: 'QA+Lead@EXAMPLE.TEST' }

describe('contrato da landing', () => {
  it('aceita captação curta e mantém o conteúdo do nome', () => {
    expect(createLeadSchema.parse(base)).toEqual({ ...base, email: 'qa+lead@example.test' })
  })

  it('suporta telefone nacional, internacional e mensagens em várias linhas', () => {
    for (const phone of ['(55) 90000-0000', '+55 55 90000-0000', '+1 202 555 0123']) {
      expect(createLeadSchema.safeParse({ ...base, phone, year: '2024', message: 'Linha 1\nLinha 2' }).success).toBe(true)
    }
  })

  it.each([{ phone: 'teste' }, { year: '0000' }, { year: 2024 }, { name: '  ' },
    { name: '111' }, { message: 'a'.repeat(4001) }, { vehicle: 'A\nB' }, { status: 'NEW' }])(
    'recusa entrada fora do contrato %#', (data) => {
      expect(createLeadSchema.safeParse({ ...base, ...data }).success).toBe(false)
    })

  it('resposta administrativa admite somente o texto', () => {
    expect(replyToLeadSchema.safeParse({ message: 'Resposta de teste', userId: 'x' }).success).toBe(false)
    expect(replyToLeadSchema.safeParse({ message: 'Mensagem de teste' }).success).toBe(true)
  })
})
