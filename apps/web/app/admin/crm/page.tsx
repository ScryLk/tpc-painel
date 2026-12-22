import { Opportunities } from '@/components/crm/Opportunities'
import { AdminShell } from '@/components/layout/AdminShell'
import { getAdminShellUser } from '@/lib/admin/me'
import { leadsPath, type Status, type LeadsResponse } from '@/components/crm/leads'
import { apiGet } from '@/lib/api/server'

export const metadata = { title: 'Oportunidades · CRM', robots: { index: false } }

const load = (status: Status) => apiGet<LeadsResponse>(leadsPath(status)).catch(() => null)

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; deal?: string; queue?: string }>
}) {
  const [user, query, NEW, REPLIED, ARCHIVED] = await Promise.all([
    getAdminShellUser(),
    searchParams,
    load('NEW'),
    load('REPLIED'),
    load('ARCHIVED'),
  ])
  return (
    <AdminShell breadcrumbs={['CRM', 'Oportunidades']} user={user}>
      <Opportunities
        initialCommercial={query.view === 'funil' || !!query.deal}
        initialDeal={typeof query.deal === 'string' && /^[a-f0-9-]{36}$/i.test(query.deal) ? query.deal : undefined}
        initialQueue={query.queue === 'ready' || query.queue === 'file-pending' || query.queue === 'reply' || query.queue === 'waiting' ? query.queue : undefined}
        initial={{ NEW, REPLIED, ARCHIVED }}
      />
    </AdminShell>
  )
}
