'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@tpc/ui'

import { useApi } from '@/lib/api/client'
import { Icon } from './Icon'
import {
  formatLeadDate,
  type LeadListItem,
  type LeadsResponse,
  appendPage,
  filterLeads,
  leadsPath,
  stages,
  type Board,
  type Stage,
} from './leads'
import { ViewSwitch } from './ViewSwitch'
import { Sales } from './Sales'
import { LeadPanel } from './LeadPanel'

const control =
  'flex min-h-10 items-center justify-center gap-2 rounded-lg border border-tpc-border-strong bg-tpc-surface px-3 text-[13px] text-[#ccc] hover:bg-tpc-elevated-2 disabled:opacity-60 lg:min-h-9'
export function Opportunities({ initial, initialCommercial = false, initialDeal, initialQueue }: { initial: Board; initialCommercial?: boolean; initialDeal?: string; initialQueue?: string }) {
  const [source, setSource] = useState<LeadListItem | null>(null)
  const [commercial, setCommercial] = useState(initialCommercial)
  const [mode, setMode] = useState<'kanban' | 'list'>('kanban')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<LeadListItem | null>(null)
  const [revision, setRevision] = useState(0)
  const [pending, setPending] = useState(0)
  const list = mode === 'list'

  return (
    <div className="flex h-full min-h-0 flex-col px-4 pt-3 pb-3 sm:px-6 lg:px-8 lg:pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold tracking-[-.04em] lg:text-3xl">Oportunidades</h1>
        {!commercial && (
          <button
            type="button"
            className={control}
            aria-label={pending ? 'Atualizando leads' : 'Atualizar leads'}
            disabled={pending > 0}
            onClick={() => setRevision((n) => n + 1)}
          >
            <span className={pending ? 'motion-safe:animate-spin' : ''}>
              <Icon name="refresh" />
            </span>
            <span className="hidden sm:inline">{pending ? 'Atualizando…' : 'Atualizar'}</span>
          </button>
        )}
      </div>
      <div className="mt-1 flex shrink-0 gap-3 border-b border-tpc-border sm:gap-7">
        {['Triagem de leads', 'Funil comercial'].map((label, i) => {
          const active = commercial === Boolean(i)
          return (
            <button
              type="button"
              key={label}
              aria-pressed={active}
              onClick={() => {
                setSource(null)
                setCommercial(Boolean(i))
              }}
              className={cn(
                'flex min-h-11 items-center gap-2 border-b-2 py-2 text-[13px] font-medium',
                active
                  ? 'border-tpc-red text-white'
                  : 'border-transparent text-[#aaa] hover:text-white',
              )}
            >
              <Icon name={i ? 'funnel' : 'inbox'} />
              {label}
            </button>
          )
        })}
      </div>
      <div hidden={commercial} className="flex min-h-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 py-3">
          <label className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-tpc-border-strong bg-tpc-surface px-3 text-[#999] focus-within:border-[#ccc] sm:max-w-sm">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Buscar nos leads carregados"
              placeholder="Buscar nos leads carregados"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="min-h-11 min-w-0 flex-1 text-base text-tpc-text outline-none placeholder:text-[#999] sm:text-[13px]"
            />
          </label>
          <ViewSwitch label="Visualização da triagem" value={mode} onChange={setMode} />
        </div>
        <div
          className={cn(
            'grid flex-1 gap-4',
            list ? 'content-start md:overflow-y-auto' : 'md:min-h-0 md:grid-cols-3 md:grid-rows-1',
          )}
        >
          {stages.map((stage) => (
            <Lane
              key={stage.id}
              stage={stage}
              initial={initial[stage.id]}
              revision={revision}
              search={search}
              list={list}
              select={setSelected}
              onPending={setPending}
            />
          ))}
        </div>
      </div>
      {commercial && <Sales initialDeal={initialDeal} initialQueue={initialQueue} source={source} clearSource={() => setSource(null)} />}
      {selected && (
        <LeadPanel
          convert={() => {
            setSource(selected)
            setSelected(null)
            setCommercial(true)
          }}
          lead={selected}
          close={() => setSelected(null)}
        />
      )}
    </div>
  )
}

interface LaneProps {
  stage: Stage
  initial: LeadsResponse | null
  revision: number
  search: string
  list: boolean
  select: (lead: LeadListItem) => void
  onPending: React.Dispatch<React.SetStateAction<number>>
}

function Lane({ stage, initial, revision, search, list, select, onPending }: LaneProps) {
  const api = useApi()
  const [page, setPage] = useState(initial)
  const [failed, setFailed] = useState(!initial)
  const [request, setRequest] = useState<{ cursor: string | null; revision: number } | null>(null)
  const busy = request !== null
  const retryCursor = useRef<string | null>(null)
  const lastRevision = useRef(0)
  const status = stage.id

  useEffect(() => {
    if (revision === lastRevision.current) return
    lastRevision.current = revision
    setRequest({ cursor: null, revision })
  }, [revision])

  useEffect(() => {
    if (!request) return
    const controller = new AbortController()
    retryCursor.current = request.cursor
    setFailed(false)
    onPending((n) => n + 1)
    api
      .get<LeadsResponse>(leadsPath(status, request.cursor), controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) {
          setPage((prev) => (request.cursor && prev ? appendPage(prev, next) : next))
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setRequest(null)
        }
      })
    return () => {
      controller.abort()
      onPending((n) => n - 1)
    }
  }, [api, status, request, onPending])

  const items = filterLeads(page?.items ?? [], search)
  const total = page?.counts[status]
  const count = total == null ? '—' : search.trim() ? items.length + ' de ' + total : total
  return (
    <section
      aria-labelledby={status}
      aria-busy={busy}
      className={cn(
        'min-w-0 rounded-xl border border-tpc-border bg-tpc-surface',
        !list &&
          'md:overflow-y-auto md:[scrollbar-width:thin] md:[scrollbar-color:#444_transparent]',
      )}
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-2 rounded-t-xl border-b border-tpc-border bg-tpc-surface px-4 py-3.5">
        <h2 id={status} className="flex items-center gap-2.5 text-sm font-medium">
          <span className="size-2 rounded-full" style={{ backgroundColor: stage.color }} />
          {stage.label}
          <span
            aria-live="polite"
            className="rounded-md bg-white/[.07] px-1.5 font-mono text-xs text-[#bbb]"
          >
            {count}
          </span>
        </h2>
        <span className="text-[#999]">
          <Icon name={stage.icon} />
        </span>
      </header>
      {failed && (
        <div role="alert" className="p-4 text-[13px] text-[#ff9b94]">
          {page
            ? 'Falha ao atualizar. Os dados anteriores foram mantidos.'
            : 'Não foi possível consultar os leads.'}
          <button
            className={cn(control, 'mt-3')}
            onClick={() => setRequest({ cursor: retryCursor.current, revision })}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {items.length > 0 ? (
        <div className={list ? 'divide-y divide-tpc-border' : 'grid gap-2.5 p-2.5'}>
          {items.map((item) => (
            <LeadRow key={item.id} lead={item} list={list} select={select} />
          ))}
        </div>
      ) : (
        !failed &&
        !busy && (
          <div
            className={cn(
              'flex items-center justify-center gap-2 px-4 text-center text-[13px]',
              list ? 'py-6' : 'flex-col py-8 md:py-16',
            )}
          >
            {!list && (
              <div className="mb-2 text-[#898989]">
                <Icon name={search.trim() ? 'search' : stage.icon} size={26} />
              </div>
            )}
            <p className="font-medium text-[#ccc]">
              {search.trim() ? 'Nenhum resultado' : stage.empty}
            </p>
            {!list && (
              <p className="max-w-52 text-xs leading-5 text-[#999]">
                {search.trim() ? 'Tente outro nome, telefone ou veículo.' : stage.hint}
              </p>
            )}
          </div>
        )
      )}
      {!failed && page?.nextCursor && (
        <button
          className={cn(control, 'mx-auto my-3')}
          disabled={busy}
          onClick={() => setRequest({ cursor: page.nextCursor, revision })}
        >
          {busy ? 'Carregando…' : 'Carregar mais'} <Icon name="chevron" />
        </button>
      )}
    </section>
  )
}

function LeadRow({
  lead,
  list,
  select,
}: {
  lead: LeadListItem
  list: boolean
  select: LaneProps['select']
}) {
  const vehicle = [lead.vehicle, lead.year].filter(Boolean).join(' ')
  return (
    <button
      type="button"
      onClick={() => select(lead)}
      aria-haspopup="dialog"
      className={cn(
        'group grid w-full min-w-0 gap-3 p-4 text-left text-[13px] transition-colors motion-reduce:transition-none',
        list
          ? 'items-center hover:bg-tpc-elevated md:grid-cols-[1fr_1fr_1.4fr_auto]'
          : 'rounded-[10px] border border-tpc-border bg-tpc-elevated hover:border-tpc-border-strong hover:bg-tpc-elevated-2',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-[#302020] text-xs font-semibold text-[#ffa39b]"
        >
          {lead.name
            .split(/\s+/)
            .slice(0, 2)
            .map((p) => p[0])
            .join('')
            .toUpperCase()}
        </span>
        <span className="min-w-0 truncate text-sm font-semibold">{lead.name}</span>
        {!list && (
          <span className="ml-auto text-[#999] group-hover:text-white">
            <Icon name="arrow" />
          </span>
        )}
      </span>
      <span className="flex min-w-0 items-center gap-2 text-[#ccc]">
        <Icon name="car" />
        <span className="truncate">{vehicle || 'Veículo não informado'}</span>
      </span>
      <span
        className={cn('text-[#aaa] [overflow-wrap:anywhere]', list ? 'truncate' : 'line-clamp-3')}
      >
        {lead.messagePreview || 'Sem mensagem'}
      </span>
      <time
        className={cn('text-xs text-[#aaa]', !list && 'border-t border-tpc-border pt-3')}
        dateTime={lead.createdAt}
      >
        {formatLeadDate(lead.createdAt)}
      </time>
    </button>
  )
}
