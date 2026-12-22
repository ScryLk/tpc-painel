import { z } from 'zod'

export const leadStatusSchema = z.enum(['NEW', 'REPLIED', 'ARCHIVED'])
export type LeadStatus = z.infer<typeof leadStatusSchema>

// Contrato de captação da landing. Telefone, veículo, ano e mensagem são opcionais.
const singleLine = (max: number) => z.string().trim().max(max)
  .regex(/^[^\p{Cc}\p{Cs}]*$/u, 'Remova os caracteres de controle.')

const validPhone = (value: string) => {
  if (!value) return true
  if (!/^\+?[\d ().-]+$/.test(value)) return false
  const digits = value.replace(/\D/g, '')
  if (/^(\d)\1+$/.test(digits)) return false
  if (value.startsWith('+') && !digits.startsWith('55')) return /^[1-9]\d{6,14}$/.test(digits)
  return /^55\d{10,11}$/.test(digits) || (!value.startsWith('+') && /^\d{10,11}$/.test(digits))
}

const messageText = z.string().trim().max(4000, 'Mensagem muito longa')
  .regex(/^[^\p{Cs}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]*$/u, 'Mensagem inválida.')

export const createLeadSchema = z.object({
  name: singleLine(120).min(2, 'Nome muito curto').regex(/\p{L}/u, 'Informe um nome válido.'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(200, 'Email muito longo')
    .email('Email inválido'),
  phone: singleLine(30).refine(validPhone, 'Informe o telefone com DDD ou prefixo internacional.').optional(),
  vehicle: singleLine(80).optional(),
  year: singleLine(4).regex(/^(?:[1-9]\d{3})?$/, 'Informe o ano com quatro dígitos.').optional(),
  message: messageText.min(5, 'Mensagem muito curta').optional(),
}).strict()

export type CreateLeadBody = z.infer<typeof createLeadSchema>

// POST /admin/leads/:id/reply
export const replyToLeadSchema = z.object({
  message: messageText.min(10, 'Resposta muito curta'),
}).strict()

export type ReplyToLeadBody = z.infer<typeof replyToLeadSchema>

// GET /admin/leads query.
export const listLeadsQuerySchema = z.object({
  status: leadStatusSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().uuid().optional(),
})

export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>
