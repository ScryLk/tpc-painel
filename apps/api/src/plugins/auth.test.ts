import Fastify from 'fastify'
import fp from 'fastify-plugin'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Role, type PrismaClient } from '@tpc/db'

import auth, { invalidateAuthUserCache } from './auth.js'
import errors from './error.js'

vi.mock('../lib/clerk.js', () => ({
  verifyClerkToken: vi.fn(async () => ({ sub: 'user-fixture' })),
  clerk: {},
}))

describe('autorização pela identidade verificada', () => {
  const app = Fastify()
  let role: Role = Role.CUSTOMER
  let inactive = false
  afterEach(async () => { await app.close() })

  it('diferencia sessão ausente, conta inativa e funções CUSTOMER/STAFF/ADMIN', async () => {
    await app.register(errors)
    await app.register(fp(async (server) => {
      const db = { user: { findUnique: async () => ({
        id: 'user-qa', role, pendingDeletion: inactive, deletedAt: null,
      }) } }
      server.decorate('prisma', db as unknown as PrismaClient)
    }, { name: 'prisma' }))
    await app.register(auth)
    const headers = { authorization: 'Bearer fixture-local' }
    app.get('/staff', { preHandler: app.requireRole(Role.STAFF) }, async () => ({ ok: true }))
    app.get('/admin', { preHandler: app.requireRole(Role.ADMIN) }, async () => ({ ok: true }))
    const visit = async (url: string) => (await app.inject({ method: 'GET', url, headers })).statusCode
    expect((await app.inject({ method: 'GET', url: '/staff' })).statusCode).toBe(401)
    expect(await visit('/staff')).toBe(403)
    role = Role.STAFF
    expect(await visit('/staff')).toBe(403) // cache anterior
    invalidateAuthUserCache('user-qa')
    expect(await visit('/staff')).toBe(200)
    expect(await visit('/admin')).toBe(403)
    role = Role.ADMIN
    invalidateAuthUserCache('user-qa')
    expect(await visit('/staff')).toBe(200)
    expect(await visit('/admin')).toBe(200)
    inactive = true
    invalidateAuthUserCache('user-qa')
    expect(await visit('/admin')).toBe(401)
  })
})
