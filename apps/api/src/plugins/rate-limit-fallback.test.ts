import Fastify from 'fastify'
import { expect, it, vi } from 'vitest'

import { env } from '../lib/env.js'
import errors from './error.js'
import limits from './rate-limit.js'

const { evaluate, disconnect } = vi.hoisted(() => ({
  evaluate: vi.fn(async (): Promise<number> => { throw new Error('Redis de teste indisponível') }),
  disconnect: vi.fn(),
}))

vi.mock('ioredis', () => ({
  Redis: class {
    on() {}
    async connect() {}
    eval = evaluate
    disconnect = disconnect
  },
}))

it('mantém a proteção local na queda do Redis e volta ao contador remoto', async () => {
  const app = Fastify()
  const mode = env.NODE_ENV
  try {
    env.NODE_ENV = 'production'
    await app.register(errors)
    await app.register(limits)
    app.post('/checkout', async () => ({ ok: true }))
    const send = () => app.inject({ method: 'POST', url: '/checkout' })
    for (let i = 0; i < 60; i++) expect((await send()).statusCode).toBe(200)
    expect((await send()).statusCode).toBe(429)
    evaluate.mockResolvedValueOnce(0)
    expect((await send()).statusCode).toBe(200)
  } finally {
    env.NODE_ENV = mode
    await app.close()
  }
  expect(disconnect).toHaveBeenCalledOnce()
})
