import {
  whatsappLink,
  appendPage,
  filterLeads,
  leadsPath,
  stages,
  type LeadListItem,
  type LeadsResponse,
} from './leads'
import { describe, expect, it } from 'vitest'

const item = (id: string): LeadListItem => ({
  id,
  status: 'NEW',
  name: 'Teste de Acentuação',
  email: 'qa@example.invalid',
  phone: '(55) 90000-0000',
  vehicle: 'Veículo',
  year: '2020',
  createdAt: '2026-01-01T00:00:00Z',
  repliedAt: null,
  messagePreview: '',
})
const page = (items: LeadListItem[], nextCursor: string | null): LeadsResponse => ({
  items,
  nextCursor,
  counts: { NEW: 31, REPLIED: 0, ARCHIVED: 0 },
})

describe('Triagem do CRM', () => {
  it('mantém os estados da API separados do funil de vendas', () => {
    expect(stages.map((s) => s.id)).toEqual(['NEW', 'REPLIED', 'ARCHIVED'])
    expect(leadsPath('REPLIED', 'x&status=NEW')).toBe(
      '/admin/leads?status=REPLIED&cursor=x%26status%3DNEW',
    )
  })
  it('alcança o 31º lead sem duplicar o anterior', () => {
    const first = page(
      Array.from({ length: 30 }, (_, i) => item(String(i + 1))),
      '30',
    )
    const merged = appendPage(first, page([item('30'), item('31')], null))
    expect(merged.items).toHaveLength(31)
    expect(merged.items.at(-1)?.id).toBe('31')
    expect(merged.nextCursor).toBeNull()
    expect(first.items).toHaveLength(30)
  })
  it.each(['acentuacao', ' VEICULO 2020 ', '5590000', '90000-0000', 'QA@', ''])(
    'busca por %s',
    (query) => {
      expect(filterLeads([item('1')], query)).toHaveLength(1)
    },
  )
  it('tolera os campos opcionais ausentes', () => {
    expect(filterLeads([{ ...item('1'), phone: null, vehicle: null }], '999')).toEqual([])
  })
})

describe('WhatsApp do atendimento', () => {
  it.each([
    ['(55) 90000-0000', '5555900000000'],
    ['+55 55 90000-0000', '5555900000000'],
    ['+54 11 2345-6789', '541123456789'],
  ])('preserva DDD e código do país em %s', (phone, expected) => {
    expect(whatsappLink(phone)).toBe('https://wa.me/' + expected)
  })
  it('não cria um link quando o número está incompleto', () => {
    expect(whatsappLink('12345')).toBeNull()
  })
})
