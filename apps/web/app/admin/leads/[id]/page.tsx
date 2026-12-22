import { getAdminShellUser } from '@/lib/admin/me'
import { leadsPath, type LeadDetail } from '@/components/crm/leads'
import { notFound } from 'next/navigation'

import { apiGet } from '@/lib/api/server'

import { LeadDetailView } from './view'

export const metadata = { title: 'Lead · Admin' }

interface PageProps {
  searchParams: Promise<{ from?: string; status?: string; cursor?: string }>
  params: Promise<{ id: string }>
}

export default async function AdminLeadDetailPage({ params, searchParams }: PageProps) {
  const { id } = await params

  let res: { lead: LeadDetail }
  try {
    res = await apiGet<{ lead: LeadDetail }>(`/admin/leads/${id}`)
  } catch {
    notFound()
  }

  const [user, query] = await Promise.all([getAdminShellUser(), searchParams])
  const status = query.status === 'REPLIED' || query.status === 'ARCHIVED' ? query.status : 'NEW'
  const back = query.from === 'crm' ? '/admin/crm' : leadsPath(status, query.cursor)
  return <LeadDetailView lead={res.lead} user={user} back={back} />
}
