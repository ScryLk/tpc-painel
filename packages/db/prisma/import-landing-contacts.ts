import { readFile } from 'node:fs/promises'

import { LeadStatus, PrismaClient } from '@prisma/client'

const [path, mode] = process.argv.slice(2)
if (!path || ![undefined, '--apply'].includes(mode)) {
  throw new Error('Uso: tsx prisma/import-landing-contacts.ts /caminho/contacts.json [--apply]')
}

type LegacyContact = {
  id: string
  createdAt: string
  reviewedAt?: string
  status?: 'pending' | 'accepted' | 'rejected'
  name: string
  email: string
  phone?: string
  vehicle?: string
  year?: string
  message?: string
  requestKey?: string
  responseMessage?: string
  rejectionMessage?: string
  rejectionReason?: string
}

const statuses = {
  pending: LeadStatus.NEW,
  accepted: LeadStatus.REPLIED,
  rejected: LeadStatus.ARCHIVED,
}
const raw: unknown = JSON.parse(await readFile(path, 'utf8'))
if (!Array.isArray(raw)) throw new Error('O arquivo deve conter uma lista de contatos')

const seen = new Set<string>()
const entries = raw.map((entry: LegacyContact, index) => {
  if (!entry || typeof entry !== 'object' || !/^[0-9a-f-]{36}$/i.test(entry.id) ||
      seen.has(entry.id) || typeof entry.name !== 'string' || typeof entry.email !== 'string' ||
      !Number.isFinite(Date.parse(entry.createdAt)) ||
      (entry.status && !(entry.status in statuses))) {
    throw new Error(`Contato inválido ou repetido na posição ${index + 1}`)
  }
  seen.add(entry.id)

  return {
    id: entry.id,
    name: entry.name,
    email: entry.email,
    phone: entry.phone,
    vehicle: entry.vehicle,
    year: entry.year,
    message: entry.message ?? '',
    source: 'landing-import',
    status: statuses[entry.status ?? 'pending'],
    createdAt: new Date(entry.createdAt),
    repliedAt: entry.reviewedAt ? new Date(entry.reviewedAt) : null,
    replyMessage: entry.status === 'rejected'
      ? [entry.rejectionReason, entry.rejectionMessage].filter(Boolean).join(' · ') || null
      : entry.responseMessage,
    idempotencyKey: entry.requestKey ?? `landing-import-${entry.id}`,
  }
})

console.log(`${entries.length} contatos validados para importação.`)
if (mode === '--apply') {
  const prisma = new PrismaClient()
  try {
    await prisma.$transaction(async (tx) => {
      for (const entry of entries) {
        await tx.lead.upsert({
          where: { idempotencyKey: entry.idempotencyKey },
          create: entry,
          update: {},
        })
      }
    })
    console.log(`${entries.length} contatos conciliados pela chave de importação.`)
  } finally {
    await prisma.$disconnect()
  }
}
