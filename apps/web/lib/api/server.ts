import { auth } from '@clerk/nextjs/server'
import { cache } from 'react'

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

interface ApiOptions {
  cache?: RequestCache
  next?: { revalidate?: number; tags?: string[] }
  requireAuth?: boolean
}

// Memoiza o token do Clerk no escopo do mesmo request RSC para evitar
// múltiplas chamadas paralelas a auth()/getToken() na mesma renderização.
const getRequestToken = cache(async (): Promise<string | null> => {
  const { getToken } = await auth()
  return getToken()
})

const buildHeaders = async (requireAuth: boolean): Promise<HeadersInit> => {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (requireAuth) {
    const token = await getRequestToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  return headers
}

// Deduplica chamadas GET idênticas (ex: /me chamado em AdminLayout e na page filha)
// durante o mesmo ciclo de renderização server-side.
const fetchJsonCached = cache(
  async (
    path: string,
    requireAuth: boolean,
    cacheMode: RequestCache,
    revalidate?: number,
  ): Promise<unknown> => {
    const headers = await buildHeaders(requireAuth)
    const res = await fetch(`${apiBase}${path}`, {
      headers,
      cache: cacheMode,
      next: revalidate !== undefined ? { revalidate } : undefined,
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`API ${path} returned ${res.status}: ${body}`)
    }
    const text = await res.text()
    if (!text.trim()) {
      throw new Error(`API ${path} returned empty response (${res.status})`)
    }
    try {
      return JSON.parse(text)
    } catch {
      throw new Error(`API ${path} returned non-JSON response (${res.status})`)
    }
  },
)

export const apiGet = async <T>(path: string, opts: ApiOptions = {}): Promise<T> => {
  const requireAuth = opts.requireAuth ?? true
  const cacheMode = opts.cache ?? 'no-store'
  if (opts.next?.tags?.length) {
    const headers = await buildHeaders(requireAuth)
    const res = await fetch(`${apiBase}${path}`, {
      headers,
      cache: cacheMode,
      next: opts.next,
    })
    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`API ${path} returned ${res.status}: ${body}`)
    }
    return JSON.parse(await res.text()) as T
  }
  return (await fetchJsonCached(path, requireAuth, cacheMode, opts.next?.revalidate)) as T
}
