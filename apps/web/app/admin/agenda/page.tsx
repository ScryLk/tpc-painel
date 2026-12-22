import { Sales } from '@/components/crm/Sales'
import { AdminShell } from '@/components/layout/AdminShell'
import { getAdminShellUser } from '@/lib/admin/me'

export const metadata = { title: 'Agenda da oficina · CRM' }
export default async function Agenda({ searchParams }: { searchParams: Promise<{day?: string; deal?: string}> }) {
  const [user, query] = await Promise.all([getAdminShellUser(), searchParams])
  const day = typeof query.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.day) ? query.day : undefined
  const deal = typeof query.deal === 'string' && /^[a-f0-9-]{36}$/i.test(query.deal) ? query.deal : undefined
  return (
    <AdminShell user={user} breadcrumbs={['CRM', 'Agenda']}>
      <div className="px-4 pt-4 pb-8 sm:px-6 lg:px-8">
        <h1 className="text-[26px] font-semibold tracking-[-.04em] lg:text-3xl">
          Agenda da oficina
        </h1>
        <Sales agenda initialDay={day} initialDeal={deal} />
      </div>
    </AdminShell>
  )
}
