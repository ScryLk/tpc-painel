import Fastify from 'fastify'
import { describe, expect, it, vi } from 'vitest'

import errors from './error.js'
import limits, { memoryCounter, policy } from './rate-limit.js'

describe('políticas de frequência', () => {
  it('separa grupos e mantém as sondas e o preflight disponíveis', () => {
    expect(policy('GET', '/health')).toBeNull()
    expect(policy('GET', '/ready')).toBeNull()
    expect(policy('OPTIONS', '/checkout')).toBeNull()
    expect(policy('POST', '/checkout')?.user).toBe(10)
    expect(policy('POST', '/me/cars/:id/photos')?.user).toBe(20)
    expect(policy('POST', '/admin/users/:id/password-reset')?.user).toBe(5)
    expect(policy('POST', '/leads')?.group).not.toBe(policy('POST', '/webhooks/mercadopago')?.group)
  })

  it('não prolonga o bloqueio e libera a janela seguinte no modo local', () => {
    const take = memoryCounter()
    expect(take('grupo', 1, 10)).toBe(0)
    expect(take('grupo', 1, 11)).toBe(59999)
    expect(take('outro', 1, 12)).toBe(0)
    expect(take('grupo', 1, 60009)).toBe(1)
    expect(take('grupo', 1, 60010)).toBe(0)
  })

  it('aplica a cota do usuário após o preHandler e antes de executar a operação', async () => {
    const app = Fastify()
    await app.register(errors)
    await app.register(limits)
    let userId = 'cliente-qa'
    const handler = vi.fn(async () => ({ ok: true }))
    app.post('/checkout', {
      preHandler: async (request) => {
        Object.assign(request, { user: { id: userId } })
      },
    }, handler)
    try {
      const send = () => app.inject({ method: 'POST', url: '/checkout' })
      for (let i = 0; i < 10; i++) expect((await send()).statusCode).toBe(200)
      const blocked = await send()
      expect(blocked.statusCode).toBe(429)
      expect(blocked.headers['cache-control']).toBe('no-store')
      expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0)
      expect(blocked.json().error.code).toBe('RATE_LIMITED')
      expect(handler).toHaveBeenCalledTimes(10)
      userId = 'outra-conta-qa'
      expect((await send()).statusCode).toBe(200)
    } finally {
      await app.close()
    }
  })
})
