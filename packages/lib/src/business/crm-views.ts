import { z } from 'zod'

export const crmViewCriteriaBase = z.object({
  query: z.string().trim().max(120).default(''),
  filter: z.enum(['all', 'mine', 'approval', 'unassigned']).default('all'),
  queue: z.enum(['all', 'overdue', 'today', 'future', 'missing', 'ready', 'file-pending', 'reply', 'waiting']).default('all'),
  modality: z.enum(['all', 'WORKSHOP', 'FILE']).default('all'),
  fileStatus: z.enum(['all', 'WAITING_FILE', 'RECEIVED', 'ANALYSIS', 'DELIVERED']).default('all'),
  approvalStatus: z.enum(['all', 'pending', 'released', 'standard', 'rejected', 'review']).default('all'),
  quoteStatus: z.enum(['all', 'DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REVIEW', 'none', 'no-expiry', 'expiring']).default('all'),
  lossReason: z.enum(['all', 'PRICE', 'DEADLINE', 'NO_SLOT', 'COMPETITOR', 'WITHDRAWAL', 'OTHER', 'LEGACY']).default('all'),
  minCents: z.number().int().min(0).max(100000000).optional(),
  maxCents: z.number().int().min(0).max(100000000).optional(),
  order: z.enum(['recent', 'deadline']).default('recent'),
  waitHours: z.union([z.literal(0), z.literal(24), z.literal(48)]).default(0),
}).strict()

export type CrmViewCriteria = z.infer<typeof crmViewCriteriaBase>
export type CrmViewMode = 'kanban' | 'list'
export function validateCrmRange(value: CrmViewCriteria, ctx: z.RefinementCtx) {
  if (value.minCents !== undefined && value.maxCents !== undefined && value.minCents > value.maxCents) {
    ctx.addIssue({ code: 'custom', message: 'Valor mínimo maior que o máximo.' })
  }
}
export const crmViewCriteria = crmViewCriteriaBase.superRefine(validateCrmRange)
export const datedQueue = (queue: string) => ['overdue', 'today', 'future', 'ready', 'reply', 'waiting'].includes(queue)
export const chronologicalView = (queue: string, order: string) => datedQueue(queue) || order === 'deadline'
