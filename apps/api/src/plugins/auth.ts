import fp from 'fastify-plugin'
import type { FastifyPluginAsync, FastifyRequest } from 'fastify'

import { Role, type User } from '@tpc/db'

import { clerk, verifyClerkToken } from '../lib/clerk.js'
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js'

// Cache curto em memória para o lookup de User no middleware de auth.
// Evita 1 round-trip de banco por requisição autenticada sem comprometer
// revogações (TTL de 30s + invalidação explícita em mudanças de role/perfil).
const AUTH_USER_CACHE_TTL_MS = 30_000
const AUTH_USER_CACHE_MAX = 500
const authUserCache = new Map<string, { user: User; expiresAt: number }>()

export const invalidateAuthUserCache = (key?: string): void => {
  if (!key) {
    authUserCache.clear()
    return
  }
  authUserCache.delete(key)
  for (const [clerkId, entry] of authUserCache) {
    if (entry.user.id === key) authUserCache.delete(clerkId)
  }
}

const getCachedAuthUser = (clerkId: string): User | null => {
  const entry = authUserCache.get(clerkId)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    authUserCache.delete(clerkId)
    return null
  }
  return entry.user
}

const setCachedAuthUser = (clerkId: string, user: User): void => {
  if (user.deletedAt || user.pendingDeletion) {
    authUserCache.delete(clerkId)
    return
  }
  if (authUserCache.size >= AUTH_USER_CACHE_MAX) {
    const firstKey = authUserCache.keys().next().value
    if (firstKey) authUserCache.delete(firstKey)
  }
  authUserCache.set(clerkId, {
    user,
    expiresAt: Date.now() + AUTH_USER_CACHE_TTL_MS,
  })
}

declare module 'fastify' {
  interface FastifyInstance {
    requireAuth: (request: FastifyRequest) => Promise<void>
    requireRole: (role: Role) => (request: FastifyRequest) => Promise<void>
  }
  interface FastifyRequest {
    user?: User
    clerkUserId?: string
  }
}

type ClerkPublicMetadata = { role?: string } & Record<string, unknown>

const deriveRole = (metadata: ClerkPublicMetadata | undefined): Role => {
  const raw = metadata?.role
  if (raw === 'tpc-staff' || raw === 'STAFF' || raw === 'staff') return Role.STAFF
  if (raw === 'admin' || raw === 'ADMIN') return Role.ADMIN
  return Role.CUSTOMER
}

const extractBearerToken = (header: string | undefined): string => {
  if (!header?.startsWith('Bearer ')) {
    throw new UnauthorizedError('Missing Bearer token')
  }
  return header.slice('Bearer '.length).trim()
}

const authPlugin: FastifyPluginAsync = async (app) => {
  app.decorate('requireAuth', async (request: FastifyRequest) => {
    const token = extractBearerToken(request.headers.authorization)

    let clerkUserId: string
    try {
      const payload = await verifyClerkToken(token)
      clerkUserId = payload.sub
    } catch (err) {
      request.log.debug({ err }, 'clerk token verification failed')
      throw new UnauthorizedError('Invalid or expired token')
    }

    request.clerkUserId = clerkUserId

    // Lazy sync: consulta cache curto em memória antes de bater no Postgres.
    // Em miss, busca no banco e faz upsert se for o primeiro acesso via Clerk.
    let user = getCachedAuthUser(clerkUserId)
    if (!user) {
      user = await app.prisma.user.findUnique({ where: { clerkId: clerkUserId } })

      if (!user) {
        const clerkUser = await clerk.users.getUser(clerkUserId)
        const primaryEmail = clerkUser.emailAddresses.find(
          (e) => e.id === clerkUser.primaryEmailAddressId,
        )?.emailAddress
        if (!primaryEmail) {
          throw new UnauthorizedError('Clerk user has no primary email')
        }
        const name =
          [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ') ||
          primaryEmail
        const phone = clerkUser.phoneNumbers[0]?.phoneNumber ?? null
        const role = deriveRole(clerkUser.publicMetadata as ClerkPublicMetadata)

        user = await app.prisma.user.upsert({
          where: { clerkId: clerkUserId },
          create: {
            clerkId: clerkUserId,
            email: primaryEmail,
            name,
            phone,
            role,
            balance: { create: {} },
            consent: { create: {} },
          },
          update: {},
        })
      }

      setCachedAuthUser(clerkUserId, user)
    }

    if (user.deletedAt || user.pendingDeletion) {
      throw new UnauthorizedError('Account is no longer active')
    }

    request.user = user
  })

  app.decorate('requireRole', (role: Role) => async (request: FastifyRequest) => {
    await app.requireAuth(request)
    const current = request.user
    if (!current) throw new UnauthorizedError()
    if (current.role !== role && current.role !== Role.ADMIN) {
      throw new ForbiddenError(`Requires role ${role}`)
    }
  })
}

export default fp(authPlugin, { name: 'auth', dependencies: ['prisma'] })
