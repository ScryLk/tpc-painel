export const crmConversationLabels = {
  NONE: 'Sem conversa', REPLY: 'A responder', WAITING: 'Aguardando cliente', ANSWERED: 'Respondida', CLOSED: 'Resolvida',
} as const
export type CrmConversationStatus = keyof typeof crmConversationLabels
export type CrmConversationSummary = { status: CrmConversationStatus; since: string | null; lastAt: string | null }
export const crmMessageKinds = { INBOUND: 'Mensagem do cliente', HUMAN: 'Resposta humana', AUTOMATIC: 'Resposta automática registrada', NOTE: 'Nota interna', SYSTEM: 'Evento de atendimento' } as const
export type CrmMessageKind = keyof typeof crmMessageKinds
export const crmMessageChannels = { WHATSAPP: 'WhatsApp', EMAIL: 'E-mail', PHONE: 'Telefone', LANDING: 'Formulário', OTHER: 'Outro canal', INTERNAL: 'Interno' } as const
export type CrmMessageChannel = keyof typeof crmMessageChannels
