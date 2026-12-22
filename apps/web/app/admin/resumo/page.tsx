import { AdminShell } from '@/components/layout/AdminShell'
import { getAdminShellUser } from '@/lib/admin/me'
import { apiGet } from '@/lib/api/server'
import type { CrmOverview } from '@tpc/lib/business'
import { Overview } from '@/components/crm/Overview'

export const metadata = { title: 'Início · CRM', robots: { index: false } }

export default async function OverviewPage() {
  const [user, initial] = await Promise.all([
    getAdminShellUser(),
    apiGet<CrmOverview>('/admin/crm/overview').catch(() => null),
  ])
  return (
    <AdminShell breadcrumbs={['CRM', 'Início']} user={user}>
      <Overview firstName={user.firstName} initial={initial} />
    </AdminShell>
  )
}
