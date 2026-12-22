import type { PrismaClient } from '@tpc/db'

export function alertConfig() {
  const {
    CRM_WHATSAPP_ENABLED: enabled,
    CRM_WHATSAPP_VERSION: version,
    CRM_WHATSAPP_PHONE_NUMBER_ID: sender,
    CRM_WHATSAPP_TEMPLATE: template,
    CRM_WHATSAPP_THOMAS_TO: to,
    WHATSAPP_API_KEY: token,
  } = process.env
  if (
    enabled !== 'true' ||
    !token ||
    !sender ||
    !/^\d+$/.test(sender) ||
    !version ||
    !/^v\d+\.\d+$/.test(version) ||
    !to ||
    !/^[1-9]\d{7,14}$/.test(to) ||
    !template ||
    !/^[a-z0-9_]+$/.test(template)
  )
    return null
  return { version, sender, template, to, token }
}

// O destinatário e o remetente nunca são recebidos do navegador.
// Diante de um resultado incerto, não reenviar automaticamente.
export async function sendNextAlert(db: PrismaClient, send = fetch) {
  const config = alertConfig()
  if (!config) return
  await db.crmAlert.updateMany({
    where: { state: 'SENDING', updatedAt: { lt: new Date(Date.now() - 120000) } },
    data: { state: 'UNKNOWN' },
  })
  const row = await db.crmAlert.findFirst({
    where: { state: 'QUEUED', nextAttempt: { lte: new Date() } },
    orderBy: { nextAttempt: 'asc' },
    include: { quote: { include: { decisionBy: { select: { name: true } } } } },
  })
  if (!row) return
  const claimed = await db.crmAlert.updateMany({
    where: { quoteId: row.quoteId, state: 'QUEUED', attempts: row.attempts },
    data: { state: 'SENDING', attempts: { increment: 1 } },
  })
  if (!claimed.count) return
  const q = row.quote
  const money = (cents: number) => (cents / 100).toFixed(2).replace('.', ',')
  const values = [
    q.decisionBy?.name ?? 'Equipe',
    q.dealId,
    String(q.revision),
    money(q.priceCents - q.discountCents),
    money(q.discountCents),
    q.special ? 'Sim' : 'Não',
    q.justification ?? '',
  ]
  const where = { quoteId: row.quoteId, state: 'SENDING' as const }
  try {
    const response = await send(
      'https://graph.facebook.com/' + config.version + '/' + config.sender + '/messages',
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
        headers: { Authorization: 'Bearer ' + config.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: config.to,
          type: 'template',
          template: {
            name: config.template,
            language: { code: 'pt_BR' },
            components: [
              {
                type: 'body',
                parameters: values.map((value) => ({
                  type: 'text',
                  text: value.replace(/\s+/g, ' ').trim(),
                })),
              },
            ],
          },
        }),
      },
    )
    if (response.status === 429 && row.attempts < 4) {
      await db.crmAlert.updateMany({
        where,
        data: { state: 'QUEUED', nextAttempt: new Date(Date.now() + 60000 * 2 ** row.attempts) },
      })
      return
    }
    const body = response.ok ? ((await response.json()) as { messages?: { id?: string }[] }) : null
    const id = body?.messages?.[0]?.id
    await db.crmAlert.updateMany({
      where,
      data: {
        state: id
          ? 'ACCEPTED'
          : response.status >= 400 && response.status < 500
            ? 'FAILED'
            : 'UNKNOWN',
        providerId: id,
      },
    })
  } catch {
    await db.crmAlert.updateMany({ where, data: { state: 'UNKNOWN' } })
  }
}

export function startCrmAlerts(db: PrismaClient, warn: () => void) {
  if (!alertConfig()) return () => {}
  let busy = false
  const tick = async () => {
    if (busy) return
    busy = true
    try {
      await sendNextAlert(db)
    } catch {
      warn()
    } finally {
      busy = false
    }
  }
  const timer = setInterval(() => void tick(), 15000)
  timer.unref()
  return () => clearInterval(timer)
}
