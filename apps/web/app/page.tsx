import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { apiGet } from '@/lib/api/server'

export default async function HomePage() {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const me = await apiGet<{ role: string }>('/me').catch(() => null)
  redirect(me?.role === 'ADMIN' || me?.role === 'STAFF' ? '/admin/resumo' : '/dashboard')
}
