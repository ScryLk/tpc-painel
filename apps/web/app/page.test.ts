import { beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from './page'
import AdminIndexPage from './admin/page'

const { auth, me } = vi.hoisted(() => ({ auth: vi.fn(), me: vi.fn() }))
vi.mock('@clerk/nextjs/server', () => ({ auth }))
vi.mock('@/lib/api/server', () => ({ apiGet: me }))
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw Error(path)
  },
}))

describe('Entrada do painel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.mockResolvedValue({ userId: 'teste' })
  })
  it.each(['ADMIN', 'STAFF'])('abre a visão geral após login de %s', async (role) => {
    me.mockResolvedValue({ role })
    await expect(HomePage()).rejects.toThrow('/admin/resumo')
    expect(me).toHaveBeenCalledWith('/me')
  })
  it('mantém o cliente no painel de pontos', async () => {
    me.mockResolvedValue({ role: 'CUSTOMER' })
    await expect(HomePage()).rejects.toThrow('/dashboard')
  })
  it('não abre o CRM sem confirmar o perfil', async () => {
    me.mockRejectedValue(Error('offline'))
    await expect(HomePage()).rejects.toThrow('/dashboard')
  })
  it('pede login a visitantes', async () => {
    auth.mockResolvedValue({ userId: null })
    await expect(HomePage()).rejects.toThrow('/sign-in')
    expect(me).not.toHaveBeenCalled()
  })
  it('redireciona o início administrativo para o resumo', () => {
    expect(AdminIndexPage).toThrow('/admin/resumo')
  })
})
