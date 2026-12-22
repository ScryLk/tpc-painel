'use client'

import { useEffect, useState } from 'react'

import { useApi } from '@/lib/api/client'
import { money } from './sales-model'

interface FollowUpItem {
  id: string
  kind: 'PROPOSAL_STALE' | 'POST_SALE'
  client: string
  vehicle: string
  plate: string | null
  phone: string | null
  service: string
  assigneeName: string
  daysAgo: number
  totalCents: number | null
  referenceAt: string
}

interface FollowUpsResponse {
  items: FollowUpItem[]
  counts: {
    proposalStale: number
    postSale: number
  }
}

const buildWhatsappUrl = (item: FollowUpItem) => {
  if (!item.phone) return null
  const digits = item.phone.replace(/\D/g, '')
  if (digits.length < 10) return null
  const text =
    item.kind === 'POST_SALE'
      ? `Olá, ${item.client}! Aqui é da TPC Performance. Passando para saber como ficou o ${item.vehicle} após o serviço de ${item.service}. Se precisar de qualquer ajuste ou dúvida, estamos à disposição!`
      : `Olá, ${item.client}! Aqui é da TPC Performance. Passando para saber se ficou alguma dúvida sobre o orçamento do ${item.vehicle} (${item.service}${item.totalCents ? ` · ${money(item.totalCents)}` : ''}) ou se gostaria de agendar.`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

export function FollowUpsPanel({
  open,
  revision,
  onChanged,
}: {
  open: (id: string) => void
  revision: number
  onChanged: () => void
}) {
  const api = useApi()
  const [data, setData] = useState<FollowUpsResponse | null>(null)
  const [tab, setTab] = useState<'ALL' | 'PROPOSAL_STALE' | 'POST_SALE'>('ALL')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [localRev, setLocalRev] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    api
      .get<FollowUpsResponse>('/admin/crm/followups', ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setData(res)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setData({ items: [], counts: { proposalStale: 0, postSale: 0 } })
      })
    return () => ctrl.abort()
  }, [api, revision, localRev])

  async function markDone(item: FollowUpItem) {
    setBusyId(item.id + item.kind)
    try {
      await api.post(`/admin/crm/${item.id}/followup-done`, { kind: item.kind })
      setLocalRev((n) => n + 1)
      onChanged()
    } finally {
      setBusyId(null)
    }
  }

  const visible =
    data?.items.filter((i) => tab === 'ALL' || i.kind === tab) ?? []

  return (
    <section className="min-w-0 rounded-xl border border-tpc-border bg-tpc-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">Follow-up e Pós-venda</h2>
          <p className="mt-1 text-xs text-[#aaa]">
            Propostas paradas há 48h+ e entregas para retorno (5 a 30 dias)
          </p>
        </div>
        <div className="flex gap-1 rounded-lg border border-tpc-border bg-tpc-bg p-0.5 text-[11px]">
          {(
            [
              ['ALL', 'Todos', data?.items.length ?? 0],
              ['PROPOSAL_STALE', 'Propostas', data?.counts.proposalStale ?? 0],
              ['POST_SALE', 'Pós-venda', data?.counts.postSale ?? 0],
            ] as const
          ).map(([id, label, count]) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={
                  'cursor-pointer rounded-md px-2 py-1 font-medium transition ' +
                  (active
                    ? 'bg-tpc-elevated text-tpc-text'
                    : 'text-[#999] hover:text-tpc-text')
                }
              >
                {label} <span className="font-mono text-[10px] opacity-80">{count}</span>
              </button>
            )
          })}
        </div>
      </div>

      {!data ? (
        <p className="mt-4 text-xs text-[#999]">Verificando follow-ups…</p>
      ) : visible.length === 0 ? (
        <p className="mt-5 rounded-lg border border-tpc-border bg-tpc-bg/40 px-3 py-5 text-center text-xs text-[#999]">
          Nenhum follow-up pendente no momento. Tudo em dia!
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-tpc-border">
          {visible.slice(0, 8).map((item) => {
            const wa = buildWhatsappUrl(item)
            const isPostSale = item.kind === 'POST_SALE'
            const isBusy = busyId === item.id + item.kind
            return (
              <li key={item.id + item.kind} className="py-3 first:pt-2 last:pb-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => open(item.id)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          'rounded-full border px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] ' +
                          (isPostSale
                            ? 'border-[#22e07a]/40 bg-[#22e07a]/10 text-[#60d4a1]'
                            : 'border-[#ffb800]/40 bg-[#ffb800]/10 text-[#ffd166]')
                        }
                      >
                        {isPostSale ? `Entregue há ${item.daysAgo}d` : `Parada há ${item.daysAgo}d`}
                      </span>
                      <span className="truncate text-[13px] font-semibold text-tpc-text">
                        {item.client}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#bbb]">
                      {item.vehicle} · {item.service}
                      {item.totalCents ? ` · ${money(item.totalCents)}` : ''}
                    </p>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {wa && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-[#22e07a]/40 bg-[#22e07a]/10 px-2.5 py-1.5 text-[11px] font-semibold text-[#60d4a1] transition hover:bg-[#22e07a]/20"
                      >
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void markDone(item)}
                      className="cursor-pointer rounded-lg border border-tpc-border-strong bg-tpc-elevated px-2.5 py-1.5 text-[11px] font-medium text-[#ddd] transition hover:bg-tpc-elevated-2 disabled:opacity-50"
                    >
                      {isBusy ? '…' : 'Feito'}
                    </button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
