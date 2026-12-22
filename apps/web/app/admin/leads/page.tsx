import { getAdminShellUser } from '@/lib/admin/me'
import { leadsPath, type LeadsResponse } from '@/components/crm/leads'
import { apiGet } from '@/lib/api/server'

import { LeadsListView } from './view'

export const metadata = { title: 'Leads · Admin' }

interface PageProps {
  searchParams: Promise<{ status?: string; cursor?: string }>
}

export default async function AdminLeadsPage({ searchParams }: PageProps) {
  const { status: rawStatus, cursor } = await searchParams
  const status = rawStatus === 'REPLIED' || rawStatus === 'ARCHIVED' ? rawStatus : 'NEW'

  const [user, leads] = await Promise.all([
    getAdminShellUser(),
    apiGet<LeadsResponse>(leadsPath(status, cursor)).catch(() => null),
  ])

  return <LeadsListView currentStatus={status} page={leads} cursor={cursor} user={user} />
}
