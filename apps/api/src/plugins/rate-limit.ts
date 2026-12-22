import { createHmac } from 'node:crypto'
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import { Redis } from 'ioredis'

import { env } from '../lib/env.js'
import { HttpError } from '../lib/errors.js'

// Minuto contado a partir da primeira tentativa. Recusas não renovam o TTL.
const increment = `
local n = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], 60000)
  ttl = 60000
end
if n > tonumber(ARGV[1]) then return math.max(1, ttl) end
return 0
`

export function policy(method: string, path: string) {
  if (method === 'OPTIONS' || path === '/health' || path === '/ready') return null
  if (path === '/leads') return { group: 'leads', ip: 120 }
  if (path === '/webhooks/mercadopago') return { group: 'webhook', ip: 600 }
  if (method === 'GET' || method === 'HEAD') return { group: 'read', ip: 600 }
  if (path === '/checkout') return { group: 'checkout', ip: 60, user: 10 }
  if (path === '/me/data-export' || path.endsWith('/password-reset') ||
      path.endsWith('/send') || path.endsWith('/test-send')) {
    return { group: 'dispatch', ip: 60, user: 5 }
  }
  if (method === 'POST' && /\/(documents|photos)$/.test(path)) {
    return { group: 'upload', ip: 120, user: 20 }
  }
  return { group: 'write', ip: 180, user: 60 }
}

export function memoryCounter() {
  const keys = new Map<string, { expires: number; hits: number }>()
  return (key: string, limit: number, now = Date.now()) => {
    let entry = keys.get(key)
    if (!entry || entry.expires <= now) {
      if (keys.size >= 10_000) {
        // Todas as janelas têm a mesma duração e as inserções seguem a ordem de expiração.
        for (const [id, record] of keys) {
          if (record.expires > now) break
          keys.delete(id)
        }
        if (keys.size >= 10_000) return 1000
      }
      keys.delete(key)
      entry = { hits: 0, expires: now + 60_000 }
      keys.set(key, entry)
    }
    return ++entry.hits > limit ? entry.expires - now : 0
  }
}

const rateLimit: FastifyPluginAsync = async (app) => {
  const local = memoryCounter()
  // Não reutilizar a conexão bloqueante do worker do BullMQ.
  const redis = env.NODE_ENV === 'test' ? null : new Redis(env.REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    connectTimeout: 1000,
    commandTimeout: 300,
    lazyConnect: true,
  })
  let degraded = false
  function offline() {
    if (!degraded) app.log.warn('Limites em memória local. Redis indisponível.')
    degraded = true
  }
  if (redis) {
    redis.on('error', offline)
    app.addHook('onClose', async () => { redis.disconnect() })
    await redis.connect().catch(offline)
  }

  async function consume(reply: FastifyReply, scope: string, subject: string, limit: number) {
    const digest = createHmac('sha256', env.CLERK_SECRET_KEY).update('tpc-rate-v1:' + subject).digest('hex')
    const key = `tpc:rate:v1:${env.NODE_ENV}:${scope}:${digest}`
    let ms: number
    if (redis) {
      try {
        ms = Number(await redis.eval(increment, 1, key, limit))
        if (degraded) app.log.info('Limites compartilhados pelo Redis restabelecidos.')
        degraded = false
      } catch {
        offline()
        ms = local(key, limit)
      }
    } else {
      ms = local(key, limit)
    }
    if (ms > 0) {
      const seconds = Math.ceil(ms / 1000)
      reply.header('Retry-After', seconds).header('Cache-Control', 'no-store')
      throw new HttpError(429, 'RATE_LIMITED', `Aguarde ${seconds} s antes de tentar novamente.`)
    }
  }

  app.addHook('onRequest', async (request, reply) => {
    const rule = policy(request.method, request.routeOptions.url ?? '')
    if (rule) await consume(reply, rule.group + ':ip', request.ip, rule.ip)
  })

  // Executar depois de requireAuth/requireRole. Nunca usar o ID enviado no corpo.
  app.addHook('onRoute', (route) => {
    const rule = policy(String(route.method), route.url)
    if (!rule?.user) return
    const limit = rule.user
    const existing = route.preHandler
    const check = async (request: FastifyRequest, reply: FastifyReply) => {
      if (request.user) await consume(reply, rule.group + ':user', request.user.id, limit)
    }
    route.preHandler = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), check]
  })
}

export default fp(rateLimit, { name: 'rate-limit' })
