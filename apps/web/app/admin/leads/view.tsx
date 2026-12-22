'use client'

import { formatCrmPhone } from '@/components/crm/phone'

import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { Card, cn } from '@tpc/ui'

import {
  leadsPath,
  stages,
  type Status,
  formatLeadDate,
  type LeadListItem,
  type LeadsResponse,
} from '@/components/crm/leads'
import { AdminShell } from '@/components/layout/AdminShell'

interface Props {
  currentStatus: Status
  page: LeadsResponse | null
  cursor?: string
  user: { firstName: string; initials: string; role: string }
}

export const LeadsListView = ({ currentStatus, page, cursor, user }: Props) => {
  const router = useRouter()
  return (
    <AdminShell breadcrumbs={['CRM', 'Atendimentos']} user={user}>
      <div className="mx-auto max-w-[1440px] px-4 py-6 md:px-8">
        <div className="mb-5">
          <h1 className="text-2xl font-semibold tracking-tight text-tpc-text">Atendimentos</h1>
          <p className="mt-1 text-[13px] text-tpc-text-secondary">
            Solicitações recebidas pelo site da TPC.
          </p>
        </div>

        <div className="mb-4 flex flex-wrap items-center gap-1.5 border-b border-tpc-border">
          {stages.map((tab) => {
            const active = tab.id === currentStatus
            const count = page?.counts[tab.id] ?? '—'
            return (
              <Link
                key={tab.id}
                href={leadsPath(tab.id)}
                className={cn(
                  'flex min-h-11 items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium transition',
                  active
                    ? 'border-tpc-red text-tpc-text'
                    : 'border-transparent text-tpc-text-secondary hover:text-tpc-text',
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    'rounded-full px-2 py-[2px] font-mono text-xs font-semibold',
                    active ? 'bg-tpc-red/15 text-[#ff8076]' : 'bg-tpc-elevated text-[#aaa]',
                  )}
                >
                  {count}
                </span>
              </Link>
            )
          })}
        </div>

        {!page ? (
          <div role="alert" className="py-6 text-sm">
            Não foi possível carregar os atendimentos.
            <button className="ml-3 underline" onClick={() => router.refresh()}>
              Tentar novamente
            </button>
          </div>
        ) : page.items.length === 0 ? (
          <Card className="p-10 text-center">
            <p className="text-sm text-tpc-text-secondary">
              {cursor
                ? 'Fim da lista.'
                : currentStatus === 'NEW'
                  ? 'Nenhum lead novo.'
                  : currentStatus === 'REPLIED'
                    ? 'Nenhum lead respondido ainda.'
                    : 'Nenhum lead arquivado.'}
            </p>
          </Card>
        ) : (
          <div className="flex flex-col gap-2">
            {page.items.map((lead) => (
              <LeadRow key={lead.id} lead={lead} cursor={cursor} />
            ))}
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-5 text-sm underline underline-offset-4">
          {cursor && <Link href={leadsPath(currentStatus)}>Voltar ao início</Link>}
          {page?.nextCursor && (
            <Link href={leadsPath(currentStatus, page.nextCursor)}>Próxima página</Link>
          )}
        </div>
      </div>
    </AdminShell>
  )
}

const LeadRow = ({ lead, cursor }: { lead: LeadListItem; cursor?: string }) => {
  return (
    <Link
      href={{
        pathname: '/admin/leads/' + lead.id,
        query: { status: lead.status, ...(cursor ? { cursor } : {}) },
      }}
      className="block [overflow-wrap:anywhere] rounded-xl border border-tpc-border bg-tpc-surface p-4 transition hover:border-tpc-border-strong hover:bg-tpc-elevated"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="text-[15px] font-semibold tracking-tight text-tpc-text">
              {lead.name}
            </span>
            <span className="text-[12px] text-tpc-text-secondary">{lead.email}</span>
          </div>
          {(lead.vehicle || lead.phone) && (
            <div className="mt-1 font-mono text-xs tracking-[0.04em] text-[#aaa]">
              {[lead.vehicle, lead.year, formatCrmPhone(lead.phone)].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
        <div className="font-mono text-xs uppercase tracking-wide text-[#aaa]">
          {formatLeadDate(lead.createdAt)}
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] leading-snug text-tpc-text-secondary">
        {lead.messagePreview}
      </p>
    </Link>
  )
}
