'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { crmLossLabels, crmQuoteLabels, crmQuoteStatus, canBookWorkshop, crmFileLabels, crmViewCriteria, datedQueue, chronologicalView, type CrmViewMode, type CrmConversationSummary } from '@tpc/lib/business'
import { useApi } from '@/lib/api/client'
import { formatCrmPlate } from './plate'
import { ViewSwitch } from './ViewSwitch'
import { Icon } from './Icon'
import { AgendaCalendar, formatLongDay } from './AgendaCalendar'
import { CrmSelect, type CrmSelectOption } from './CrmSelect'
import { formatLeadDate, type LeadListItem } from './leads'
import {
  approvals,
  button,
  clock,
  durationLabel,
  dealProtocol,
  money,
  quoteApprovalLabel,
  visitLabel,
  orderedQueue,
  primary,
  stages,
  today,
  type Agenda,
  type Deal,
  type Team,
} from './sales-model'
import { SalesDrawer, type Panel } from './SalesDrawer'
import { ConversationDrawer, ConversationBadge } from './ConversationDrawer'
import { SavedViews, type SavedView } from './SavedViews'
import { SalesFilters, approvalFilters, proposalFilters, lossFilters, modalityFilters, fileFilters, emptyCommercial, type CommercialFilters, type SalesFilterValues } from './SalesFilters'

type Stage = keyof typeof stages
type BoardPage = {
  items: Deal[]
  counts: Record<Stage, number>
  amounts: Record<Stage, number>
  next: Record<Stage, number | null>
  exactId: string | null
  nextQueue: { number: number; dueAt: string } | null
}

const queueOptions: CrmSelectOption[] = [
  { value: 'all', label: 'Todas as etapas', group: 'Geral', icon: 'board' },
  { value: 'reply', label: 'A responder', group: 'Conversas', icon: 'message' },
  { value: 'waiting', label: 'Aguardando cliente', group: 'Conversas', icon: 'hourglass' },
  { value: 'overdue', label: 'Atrasados', group: 'Retornos', icon: 'warning' },
  { value: 'today', label: 'Retornos de hoje', group: 'Retornos', icon: 'calendar' },
  { value: 'future', label: 'Futuros', group: 'Retornos', icon: 'clock' },
  { value: 'missing', label: 'Sem próximo passo', group: 'Retornos', icon: 'inbox' },
  { value: 'ready', label: 'Prontos para agendar', group: 'Operação', icon: 'calendarCheck' },
  { value: 'file-pending', label: 'Arquivo pendente', group: 'Operação', icon: 'document' },
]
const queueLabels = Object.fromEntries(queueOptions.map(option => [option.value, option.label]))

const stageColors: Record<Stage, string> = {
  QUALIFY: '#ff7164',
  EVALUATE: '#b29dff',
  QUOTE: '#edb94f',
  SENT: '#699ffe',
  NEGOTIATE: '#6bcdd2',
  WON: '#60d4a1',
  LOST: '#929296',
}

function StageDot({ stage }: { stage: Stage }) {
  return <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: stageColors[stage] }} />
}

function DealIdentity({ deal, list = false }: { deal: Deal; list?: boolean }) {
  const vehicle = deal.vehicle?.trim() || [deal.brand, deal.model, deal.year].filter(Boolean).join(' ')
  return (
    <>
      <span className={list ? 'grid gap-1' : 'flex flex-col-reverse gap-1'}>
        {deal.client?.trim() && <strong className="text-sm leading-5 font-semibold text-tpc-text">{deal.client}</strong>}
        <span className="font-mono text-xs tabular-nums text-tpc-text-tertiary">{dealProtocol(deal.number)}</span>
      </span>
      <span className="grid gap-1 text-[13px] text-tpc-text-secondary">
        {(vehicle || deal.plate) && (
          <span className="flex flex-wrap items-center gap-x-2 font-medium text-tpc-text">
            {vehicle && <span className="inline-flex min-w-0 items-center gap-1.5">{!list && <Icon name="car" />}<span>{vehicle}</span></span>}
            {deal.plate && <span className="font-mono text-xs text-tpc-text-tertiary">Final {deal.plate.slice(-4)}</span>}
          </span>
        )}
        {deal.service && <span>{deal.service}</span>}
        {deal.modality === 'FILE' && <span className="text-xs font-medium text-tpc-yellow">Por arquivo</span>}
      </span>
    </>
  )
}

function QuoteBadge({ deal, day, list = false }: { deal: Deal; day: string; list?: boolean }) {
  const quote = deal.quotes[0]
  if (!quote) return deal.modality === 'FILE' ? <span className="text-xs text-[#ff9289]">{deal.fileStatus ? crmFileLabels[deal.fileStatus] : 'Por arquivo'}</span> : deal.stage === 'WON' ? (
    <span className="grid gap-1 text-xs"><span className="text-[#ff9289]">Aceite · A conferir</span><span className="text-[#aaa]">Agenda · {visitLabel(deal.appointment)}</span></span>
  ) : deal.appointment ? <span className="text-xs text-[#aaa]">Agenda · {visitLabel(deal.appointment)}</span> : null
  const state = crmQuoteStatus(quote, day)
  const previous = deal.stage === 'LOST' || quote.approval === 'REJECTED' || !['DRAFT', 'SENT', 'ACCEPTED'].includes(state)
  const pending = quote.approval === 'PENDING' || quoteApprovalLabel(quote) === 'A conferir'
  return (
    <span className={list ? 'grid gap-0.5 text-xs' : 'grid gap-1 border-t border-tpc-border pt-2 text-xs [overflow-wrap:anywhere]'}>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-tpc-text">
        <span className={previous ? 'text-[#bbb]' : 'text-sm font-medium'}>{previous && <span className="font-sans">Última proposta · </span>}{money(quote.priceCents - quote.discountCents)}</span><span className="text-[#aaa]">v{quote.revision}</span>
      </span>
      <span className={pending ? 'text-[#f1ce87]' : quote.approval === 'REJECTED' ? 'text-[#ff978d]' : 'text-[#c6c6ca]'}>Liberação · {quoteApprovalLabel(quote)}</span>
      <span className={state === 'ACCEPTED' ? 'text-[#60d4a1]' : ['REVIEW','EXPIRED','DECLINED'].includes(state) ? 'text-[#ff9289]' : 'text-[#ddd]'}>Cliente · {crmQuoteLabels[state]}</span>
      {deal.modality === 'FILE' ? <span className="text-[#ff9289]">Arquivo · {deal.fileStatus ? crmFileLabels[deal.fileStatus] : 'A conferir'}</span> : <span className="text-[#aaa]">Agenda · {visitLabel(deal.appointment)}</span>}
    </span>
  )
}

function TaskBadge({ deal }: { deal: Deal }) {
  const task = deal.tasks?.[0]
  if (!task) return null
  const overdue = Date.parse(task.dueAt) < Date.now()
  return (
    <span
      className={
        'grid gap-1 rounded-md border px-2 py-1.5 text-xs ' +
        (overdue
          ? 'border-[#81423d] bg-[#2a1715] text-[#ff9a8f]'
          : 'border-[#3b414a] bg-[#202329] text-[#edeef1]')
      }
    >
      <span className="text-[13px] font-semibold [overflow-wrap:anywhere]">{task.title}</span>
      <span>
        {overdue ? 'Atrasado · ' : ''}
        {formatLeadDate(task.dueAt)}
      </span>
    </span>
  )
}

export function Sales({
  agenda = false,
  source,
  clearSource,
  initialDeal,
  initialDay,
  initialQueue,
}: {
  agenda?: boolean
  source?: LeadListItem | null
  clearSource?: () => void
  initialDeal?: string
  initialDay?: string
  initialQueue?: string
}) {
  const api = useApi()
  const [panel, setPanel] = useState<Panel | null>(() =>
    source
      ? { kind: 'create', lead: source }
      : initialDeal
        ? { kind: 'detail', id: initialDeal }
        : null,
  )
  const [team, setTeam] = useState<Team>()
  const [day, setDay] = useState(() => initialDay ?? today())
  const [data, setData] = useState<Agenda>()
  const [board, setBoard] = useState<BoardPage>()
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const [revision, refresh] = useState(0)
  const [filter, setFilter] = useState('all')
  const [queue, setQueue] = useState(initialQueue && Object.hasOwn(queueLabels, initialQueue) ? initialQueue : 'all')
  const [commercial, setCommercial] = useState<CommercialFilters>(emptyCommercial)
  const commercialCount = Object.values(commercial).filter(value => value !== 'all' && value !== undefined).length
  const ready = queue === 'ready'
  const [mode, setMode] = useState<CrmViewMode>(() => initialQueue && datedQueue(initialQueue) ? 'list' : 'kanban')
  const [order, setOrder] = useState('recent')
  const [waitHours, setWaitHours] = useState(0)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const conversationDirty = useRef(false)
  const chronological = chronologicalView(queue, order)
  const parsedCriteria = crmViewCriteria.safeParse({ query: search.trim(), filter, queue, ...commercial, order, waitHours })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    current.current = controller
    setBusy(true)
    setError('')
    const timer = window.setTimeout(
      () => {
        const request = agenda
          ? api.get<Agenda>('/admin/crm/agenda?day=' + day, controller.signal)
          : api.post<BoardPage>(
              '/admin/crm/board',
              { query: search.trim(), filter, queue, ...commercial, order, waitHours },
              { signal: controller.signal },
            )
        Promise.all([api.get<Team>('/admin/crm/team', controller.signal), request])
          .then(([t, result]) => {
            if (controller.signal.aborted) return
            setTeam(t)
            if (agenda) setData(result as Agenda)
            else setBoard(result as BoardPage)
          })
          .catch(() => {
            if (!controller.signal.aborted)
              setError('Não foi possível consultar o CRM. Atualize para tentar novamente.')
          })
          .finally(() => {
            if (!controller.signal.aborted) {
              setBusy(false)
              setSearching(false)
            }
          })
      },
      agenda || !search.trim() ? 0 : 250,
    )
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [api, agenda, day, revision, search, filter, queue, commercial, order, waitHours])

  // A agenda é compartilhada. Preserve a ficha e os dados digitados durante uma edição.
  useEffect(() => {
    if ((!agenda && queue === 'all') || busy || panel || conversationId) return
    const update = () => {
      if (!document.hidden) refresh((n) => n + 1)
    }
    const timer = window.setInterval(update, 30000)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [agenda, busy, panel, queue, conversationId])

  async function loadMore(stage?: Stage) {
    const cursor = stage ? board?.next[stage] : board?.nextQueue?.number
    if (!cursor || busy || searching) return
    const signal = current.current?.signal
    setBusy(true)
    setError('')
    try {
      const result = await api.post<BoardPage>(
        '/admin/crm/board',
        {
          query: search.trim(),
          filter,
          queue,
          ...commercial, order, waitHours,
          ...(stage ? { stage } : { cursorDue: board?.nextQueue?.dueAt }),
          cursor,
        },
        { signal },
      )
      if (!signal?.aborted) {
        setBoard((previous) => {
          if (!previous) return result
          const ids = new Set(previous.items.map((item) => item.id))
          return {
            ...previous,
            counts: result.counts,
            amounts: result.amounts,
            next: stage ? { ...previous.next, [stage]: result.next[stage] } : previous.next,
            nextQueue: stage ? previous.nextQueue : result.nextQueue,
            items: [...previous.items, ...result.items.filter((item) => !ids.has(item.id))],
          }
        })
      }
    } catch {
      if (!signal?.aborted) setError('Não foi possível carregar mais oportunidades.')
    } finally {
      if (!signal?.aborted) setBusy(false)
    }
  }

  async function togglePriority() {
    if (busy || !data) return
    setBusy(true)
    setError('')
    try {
      await api.put('/admin/crm/agenda', { day, priority: !data.priority })
      refresh((n) => n + 1)
    } catch {
      setError('Não foi possível alterar a ordem da fila. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  function changeSearch(value: string) {
    current.current?.abort()
    setBoard(undefined)
    setSearching(true)
    setSearch(value)
  }

  function changeQueue(value: string) {
    if (value === queue) return
    current.current?.abort()
    setBoard(undefined)
    setSearching(true)
    setQueue(value)
    setMode(datedQueue(value) ? 'list' : 'kanban')
  }

  function applyFilters(values: SalesFilterValues) {
    current.current?.abort()
    setBoard(undefined)
    setSearching(true)
    setFilter(values.filter)
    setCommercial(values.commercial)
    setOrder(values.order)
    setWaitHours(values.waitHours)
  }

  function clearFilters() {
    current.current?.abort()
    setBoard(undefined)
    setSearching(true)
    setSearch('')
    setFilter('all')
    setQueue('all')
    setCommercial({ ...emptyCommercial })
    setOrder('recent')
    setWaitHours(0)
    setMode('kanban')
  }

  function applyView(view: SavedView | null) {
    if (!view) { clearFilters(); return }
    const { query, filter, queue, order, waitHours, ...commercial } = view.criteria
    current.current?.abort()
    setBoard(undefined)
    setSearching(true)
    setSearch(query)
    setFilter(filter)
    setQueue(queue)
    setOrder(order)
    setWaitHours(waitHours)
    setMode(view.mode)
    setCommercial(commercial)
  }
  function openConversation(id: string) {
    conversationDirty.current = false
    setConversationId(id)
  }
  function changedConversation(summary: CrmConversationSummary) {
    conversationDirty.current = true
    setBoard(previous => previous && ({ ...previous, items: previous.items.map(item => item.id === conversationId ? { ...item, conversation: summary } : item) }))
  }
  function conversationButton(d: Deal) {
    return (
      <button
        type="button"
        aria-label={'Abrir conversa de ' + d.client}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg text-[13px] font-medium text-tpc-text-secondary hover:text-tpc-accent"
        onClick={() => openConversation(d.id)}
      >
        <Icon name="message" size={16} /> Conversa
      </button>
    )
  }

  const rail = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })
  const railVisible = !agenda && !!board && !!team && mode === 'kanban'
  useEffect(() => {
    const element = rail.current
    if (!railVisible || !element) return
    const update = () => {
      const start = element.scrollLeft <= 1
      const end = element.scrollLeft + element.clientWidth >= element.scrollWidth - 1
      setEdges(prev => prev.start === start && prev.end === end ? prev : { start, end })
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    element.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', update)
    }
  }, [railVisible])
  function moveStage(direction: number) {
    const board = rail.current
    if (!board) return
    const width = board.querySelector('section')?.offsetWidth ?? 0
    board.scrollBy({ left: direction * (width + 12) })
  }
  const open = (id: string) => setPanel({ kind: 'detail', id })
  const reserve = (id: string) => setPanel({ kind: 'reserve', id })
  const total = board ? Object.values(board.counts).reduce((sum, count) => sum + count, 0) : null
  const exact = board?.items.find((item) => item.id === board.exactId)
  return (
    <section className={agenda ? 'flex min-h-0 flex-1 flex-col pt-5 text-sm' : 'sales-workspace flex min-w-0 flex-1 flex-col pt-3 text-sm'}>
      {agenda ? (
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[348px_minmax(0,1fr)]">
          <AgendaCalendar
            selectedDay={day}
            onSelectDay={(nextDay) => {
              if (nextDay !== day) {
                setData(undefined)
                setDay(nextDay)
              }
            }}
            markers={data?.markers ?? []}
            revision={revision}
            onChanged={() => refresh((n) => n + 1)}
          />
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-tpc-text">
                  {formatLongDay(day)}
                </h2>
                <p className="mt-0.5 text-xs text-tpc-text-secondary">
                  {data
                    ? `${data.items.length} visita${data.items.length === 1 ? '' : 's'} · ${data.requests.length} reserva${data.requests.length === 1 ? '' : 's'} · ${(data.markers ?? []).length} marcador${(data.markers ?? []).length === 1 ? '' : 'es'}`
                    : 'Carregando agenda do dia…'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className={button}
                  aria-label="Atualizar dados"
                  disabled={busy}
                  onClick={() => refresh((n) => n + 1)}
                >
                  <Icon name="refresh" />
                </button>
                {day >= today() && (
                  <button
                    className={button}
                    disabled={!team}
                    onClick={() => setPanel({ kind: 'create', plannedDay: day })}
                  >
                    Nova visita
                  </button>
                )}
                <Link href="/admin/crm?view=funil&queue=ready" className={button}>Prontos para agendar <Icon name="arrow" size={14} /></Link>
                {team?.admin && (
                  <button className={button} onClick={() => setPanel({ kind: 'team' })}>
                    Equipe
                  </button>
                )}
                <button
                  className={primary}
                  disabled={!team}
                  onClick={() => setPanel({ kind: 'create', walkIn: true })}
                >
                  <span aria-hidden className="text-lg leading-none">
                    +
                  </span>
                  Chegada sem reserva
                </button>
              </div>
            </div>
            {error && (
              <p role="alert" className="mb-4 text-[#ff998d]">
                {error}
              </p>
            )}
            {!data && busy && <p role="status">Carregando…</p>}
            {data && team && (
              <Workshop data={data} open={open} busy={busy} toggle={() => void togglePriority()} />
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="sales-toolbar">
            <label className="sales-search flex min-w-0 items-center gap-2 rounded-lg border border-tpc-border bg-tpc-surface pl-3 pr-1 text-tpc-text-tertiary focus-within:border-tpc-accent">
              <Icon name="search" />
              <input
                type="search"
                aria-label="Buscar oportunidades"
                placeholder="Buscar no funil"
                aria-description="Nome, veículo, placa, telefone ou protocolo"
                value={search}
                maxLength={120}
                onChange={(event) => changeSearch(event.target.value)}
                className="h-11 min-w-0 flex-1 bg-transparent text-base text-tpc-text outline-none placeholder:text-[#999] sm:text-[13px]"
              />
              {search && (
                <button
                  type="button"
                  className="grid size-11 shrink-0 place-items-center"
                  aria-label="Limpar busca"
                  onClick={() => changeSearch('')}
                >
                  <Icon name="close" />
                </button>
              )}
            </label>
            <div className="sales-filters flex min-w-0 items-center gap-2">
              <CrmSelect
                variant="button"
                ariaLabel="Filas de retorno"
                compactLabel="Fila"
                value={queue}
                highlighted={queue !== 'all'}
                options={queueOptions}
                onChange={changeQueue}
                className="sales-queue"
              />
              <SalesFilters queue={queue} values={{ filter, commercial, order, waitHours }} onApply={applyFilters} />
              {parsedCriteria.success && <SavedViews criteria={parsedCriteria.data} mode={mode} autoApply={!initialDeal && !initialQueue} onApply={applyView} />}
            </div>
            <ViewSwitch label="Visualização do funil" value={mode} onChange={setMode} />
            <div className="sales-actions flex shrink-0 items-center gap-2 whitespace-nowrap">
              <button
                className={button + ' sales-secondary'}
                aria-label="Atualizar dados"
                title="Atualizar dados"
                disabled={busy}
                onClick={() => refresh((n) => n + 1)}
              >
                <span className={busy ? "motion-safe:animate-spin" : undefined}><Icon name="refresh" /></span>
              </button>
              {team?.admin && (
                <button className={button + ' sales-secondary'} aria-label="Equipe" title="Equipe" onClick={() => setPanel({ kind: 'team' })}>
                  <Icon name="team" />
                </button>
              )}
              <button
                aria-label="Nova oportunidade" title="Nova oportunidade"
                className={primary + ' sales-create'}
                disabled={!team}
                onClick={() => setPanel({ kind: 'create', walkIn: false })}
              >
                <Icon name="plus" size={18} />
                <span className="sales-create-label">Nova oportunidade</span>
              </button>
            </div>
          </div>
          {error && (
            <p role="alert" className="mb-4 text-[#ff998d]">
              {error}
            </p>
          )}
          <div className="flex min-h-11 shrink-0 items-center gap-2">
            <div
              className="crm-scroll flex min-w-0 flex-1 items-center gap-2 overflow-x-auto text-[13px] whitespace-nowrap text-tpc-text-tertiary [&>*]:shrink-0"
              role="status" aria-atomic="true"
            >
              {busy || searching
                ? 'Consultando oportunidades…'
                : total !== null
                  ? total + (total === 1 ? ' oportunidade' : ' oportunidades')
                  : ''}
              {queue !== 'all' && <span className="text-tpc-accent sales-selected-queue">{queueLabels[queue]}</span>}
              {queue === 'waiting' && waitHours > 0 && <span className="rounded-md border border-tpc-border px-2 py-1">Há {waitHours} h ou mais</span>}
              {!datedQueue(queue) && order === 'deadline' && <span className="rounded-md border border-tpc-border px-2 py-1">Por prazo</span>}
              {filter !== 'all' && (
                <span className="rounded-md border border-tpc-border px-2 py-1">
                  {filter === 'mine'
                    ? 'Minhas oportunidades'
                    : filter === 'unassigned'
                      ? 'Sem responsável'
                      : approvals.PENDING}
                </span>
              )}
              {commercial.approvalStatus !== 'all' && <span className="rounded-md border border-tpc-border px-2 py-1">{approvalFilters[commercial.approvalStatus as keyof typeof approvalFilters]}</span>}
              {commercial.quoteStatus !== 'all' && <span className="rounded-md border border-tpc-border px-2 py-1">{proposalFilters[commercial.quoteStatus as keyof typeof proposalFilters]}</span>}
              {commercial.lossReason !== 'all' && <span className="rounded-md border border-tpc-border px-2 py-1">{lossFilters[commercial.lossReason as keyof typeof lossFilters]}</span>}
              {commercial.modality !== 'all' && <span className="rounded-md border border-tpc-border px-2 py-1">{modalityFilters[commercial.modality as keyof typeof modalityFilters]}</span>}
              {commercial.fileStatus !== 'all' && <span className="rounded-md border border-tpc-border px-2 py-1">{fileFilters[commercial.fileStatus as keyof typeof fileFilters]}</span>}
              {(commercial.minCents !== undefined || commercial.maxCents !== undefined) && <span className="rounded-md border border-tpc-border px-2 py-1">{commercial.minCents !== undefined ? 'Desde ' + money(commercial.minCents) : ''}{commercial.minCents !== undefined && commercial.maxCents !== undefined ? ' · ' : ''}{commercial.maxCents !== undefined ? 'Até ' + money(commercial.maxCents) : ''}</span>}
              {(search || filter !== 'all' || queue !== 'all' || !!commercialCount || order !== 'recent') && (
                <button type="button" className="text-[#ff9289] underline" onClick={clearFilters}>
                  Limpar filtros
                </button>
              )}
            </div>
            {railVisible && !(edges.start && edges.end) && (
              <div className="flex shrink-0 gap-2">
                {([-1, 1] as const).map(direction => (
                  <button
                    key={direction}
                    className="grid size-11 place-items-center rounded-lg text-tpc-text-secondary enabled:hover:bg-tpc-elevated disabled:opacity-40"
                    aria-label={direction < 0 ? 'Etapas anteriores' : 'Próximas etapas'}
                    disabled={direction < 0 ? edges.start : edges.end}
                    onClick={() => moveStage(direction)}
                  >
                    <span className={direction < 0 ? 'rotate-90' : '-rotate-90'}><Icon name="chevron" size={18} /></span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {exact && (
            <button
              type="button"
              onClick={() => open(exact.id)}
              className="mb-3 shrink-0 self-start rounded-lg border border-[#81423d] bg-[#2a1715] px-3 py-2 text-left text-xs text-[#ffc2bb]"
            >
              Abrir {dealProtocol(exact.number)} · {exact.client || exact.vehicle} →
            </button>
          )}
          {board && team && (
            <>
              {!team.thomasId && !team.secretaryIds.length && (
                <p className="mb-4 text-[13px] text-[#bbb]">
                  A equipe já pode registrar oportunidades. Para emitir orçamentos, um administrador
                  precisa vincular as contas em Equipe.
                </p>
              )}
              {mode === 'list' ? (
                <section className="sales-results crm-scroll min-h-0 flex-1 scroll-pt-14 overflow-auto rounded-xl border border-tpc-border bg-tpc-surface" aria-label="Lista de oportunidades">
                  <div className="sales-list-head sticky top-0 z-10 items-center border-b border-tpc-border bg-tpc-elevated text-xs font-medium text-tpc-text-secondary">
                    <div className="sales-fields">
                      <span>Cliente</span>
                      <span>Veículo e serviço</span>
                      <span>Etapa e responsável</span>
                      <span>Acompanhamento</span>
                      <span>Proposta e agenda</span>
                    </div>
                    <span className="text-center">Ações</span>
                  </div>
                  <div className="grid divide-y divide-tpc-border">
                    {(chronological ? board.items : [...board.items].sort((a,b) => b.number - a.number)).map(d => (
                      <article key={d.id} data-deal-id={d.id} className="sales-row transition-colors duration-150 hover:bg-tpc-elevated focus-within:bg-tpc-elevated">
                        <button type="button" aria-haspopup="dialog" onClick={() => open(d.id)} className="sales-fields text-left [overflow-wrap:anywhere]">
                          <DealIdentity deal={d} list />
                          <span className="sales-stage grid gap-1 text-[13px]">
                            <span className="flex items-center gap-2 font-medium"><StageDot stage={d.stage} />{stages[d.stage]}</span>
                            <span className="text-xs text-tpc-text-tertiary">{d.assignee?.name ?? 'Sem responsável'}</span>
                            {d.stage === 'LOST' && <span className="text-xs text-tpc-accent">{crmLossLabels[d.events?.[0]?.lossReason ?? 'LEGACY']}</span>}
                          </span>
                          <span className="sales-detail grid justify-items-start gap-1">
                            <ConversationBadge summary={d.conversation} />
                            <TaskBadge deal={d} />
                          </span>
                          <span className="sales-detail sales-quote grid gap-1">
                            <QuoteBadge deal={d} day={team.today} list />
                            {ready && d.quotes[0]?.acceptedAt && <span className="text-xs text-tpc-green">Aceite · {formatLeadDate(d.quotes[0].acceptedAt)}</span>}
                          </span>
                        </button>
                        <div className="sales-row-actions flex items-center gap-3 whitespace-nowrap">
                          {conversationButton(d)}
                          {canBookWorkshop(d) && <button className={primary + ' !px-2'} type="button" aria-label={'Reservar visita de ' + d.client} onClick={() => reserve(d.id)}>Reservar visita</button>}
                        </div>
                      </article>
                    ))}
                    {!board.items.length && <p className="p-5 text-sm text-[#aaa]">Nenhuma oportunidade nesta fila.</p>}
                    {board.nextQueue && <button className={button} disabled={busy} onClick={() => void loadMore()}>Carregar mais oportunidades</button>}
                    {!chronological && Object.entries(board.next).filter(([,cursor]) => cursor !== null).map(([stage]) => <button key={stage} className={button} disabled={busy} onClick={() => void loadMore(stage as Stage)}>Carregar mais · {stages[stage as Stage]}</button>)}
                  </div>
                </section>
              ) : (
                <div
                  ref={rail}
                  className="sales-results crm-scroll flex min-h-0 flex-1 gap-3 overflow-x-auto overflow-y-hidden pb-2"
                  role="region"
                  aria-label="Etapas do funil comercial"
                  tabIndex={0}
                >
                  {Object.entries(stages).map(([id, label]) => {
                    const stage = id as Stage
                    const group = board.items.filter((d) => d.stage === stage)
                    const count = board.counts[stage]
                    return (
                      <section
                        key={id}
                        aria-label={label}
                        className="flex min-w-0 w-[min(284px,92%)] shrink-0 flex-col overflow-hidden rounded-xl border border-tpc-border bg-tpc-surface"
                      >
                        <header className="relative grid min-h-[68px] content-start gap-1 rounded-t-xl border-b border-tpc-border bg-tpc-surface px-3 py-3">
                        <h2 className="flex items-center gap-2 font-semibold">
                          <StageDot stage={stage} />
                          {label}
                          <span className="ml-auto rounded-md bg-tpc-elevated-2 px-1.5 py-0.5 font-mono text-xs text-tpc-text-secondary">{count}</span>
                        </h2>
                        {board.amounts[stage] > 0 && <p className="font-mono text-xs text-[#bbb]">{money(board.amounts[stage])} · vigente</p>}
                        </header>
                        <div
                          className="crm-scroll grid min-h-0 flex-1 auto-rows-max content-start gap-2 overflow-y-auto overscroll-y-contain p-2"
                          role="region"
                          aria-label={'Oportunidades em ' + label}
                          tabIndex={0}
                        >
                          {group.map((d) => (
                            <article key={d.id} data-deal-id={d.id} className="min-w-0 overflow-hidden rounded-lg border border-tpc-border bg-tpc-elevated [overflow-wrap:anywhere] transition-colors duration-150 hover:border-tpc-border-strong focus-within:border-[#ff9289]">
                              <button className="grid w-full min-w-0 gap-1.5 p-3 text-left" onClick={() => open(d.id)} type="button">
                                <DealIdentity deal={d} />
                                <TaskBadge deal={d} />
                                <ConversationBadge summary={d.conversation} />
                                <QuoteBadge deal={d} day={team.today} />
                                {d.stage === 'LOST' && <span className="text-xs text-[#ff9289]">Perda · {crmLossLabels[d.events?.[0]?.lossReason ?? 'LEGACY']}</span>}
                              </button>
                              <div className="mx-3 flex items-center justify-between gap-2 border-t border-tpc-border text-xs text-[#bcbcc1]">
                                <span>{d.assignee?.name ?? 'Sem responsável'}</span>
                                {conversationButton(d)}
                              </div>
                              {canBookWorkshop(d) && <button type="button" aria-label={'Reservar visita de ' + d.client} onClick={() => reserve(d.id)} className={primary + ' mx-3 mb-3 w-[calc(100%-1.5rem)]'}>Reservar visita <Icon name="arrow" /></button>}
                            </article>
                          ))}
                          {board.next[stage] && (
                            <button
                              type="button"
                              disabled={busy || searching}
                              className={button + ' w-full'}
                              onClick={() => void loadMore(stage)}
                            >
                              Carregar mais · {group.length} de {count}
                            </button>
                          )}
                          {!group.length && (
                            <p className="py-6 text-center text-[13px] text-[#999]">
                              {search || filter !== 'all'
                                ? 'Nenhum resultado'
                                : 'Sem oportunidades'}
                            </p>
                          )}
                        </div>
                      </section>
                    )
                  })}
                </div>
              )}
              {mode === 'kanban' && board.nextQueue && <button className={button + ' mt-2 shrink-0 self-start'} disabled={busy} onClick={() => void loadMore()}>Carregar mais oportunidades</button>}
            </>
          )}
        </>
      )}
      {team && panel && (
        <SalesDrawer
          key={panel.kind === 'detail' || panel.kind === 'reserve' ? panel.kind + panel.id : panel.kind}
          panel={panel}
          team={team}
          agenda={agenda}
          openConversation={openConversation}
          close={() => {
            setPanel(null)
            clearSource?.()
          }}
          saved={(id) => {
            refresh((n) => n + 1)
            if (id && panel.kind !== 'reserve') open(id)
            else if (!id) setPanel(null)
            clearSource?.()
            if (agenda && panel.kind === 'create' && panel.walkIn && day !== today()) {
              setData(undefined)
              setDay(today())
            }
          }}
        />
      )}
      {conversationId && <ConversationDrawer key={conversationId} id={conversationId} changed={changedConversation} close={() => {
        setConversationId(null)
        if (conversationDirty.current && (queue === 'reply' || queue === 'waiting')) refresh(n => n + 1)
      }} />}
    </section>
  )
}

function Workshop({
  data,
  open,
  busy,
  toggle,
}: {
  data: Agenda
  open: (id: string) => void
  busy: boolean
  toggle: () => void
}) {
  const queue = orderedQueue(data.items, data.priority)
  const groups = [
    { label: 'Na fila', rows: queue },
    {
      label: 'Em atendimento',
      rows: data.items.filter((d) => d.appointment?.startedAt && !d.appointment.completedAt),
    },
    {
      label: 'Em confirmação',
      rows: data.items.filter(d => d.appointment?.status === 'PENDING' && !d.appointment.arrivedAt).sort((a,b) => (a.appointment?.time ?? '99').localeCompare(b.appointment?.time ?? '99')),
    },
    {
      label: 'Previstos',
      rows: data.items
        .filter((d) => d.appointment?.status === 'CONFIRMED' && !d.appointment.arrivedAt)
        .sort((a, b) => (a.appointment?.time ?? '99').localeCompare(b.appointment?.time ?? '99')),
    },
    {
      label: 'Concluídos',
      rows: data.items.filter((d) => d.appointment?.completedAt),
    },
  ]
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-y border-tpc-border py-4">
        <div>
          <h2 className="font-semibold">Ordem de atendimento</h2>
          <p className="mt-1 text-[13px] text-[#aaa]">
            A regra vale para toda a equipe neste dia. Empates seguem a chegada.
          </p>
        </div>
        <div
          role="group"
          aria-label="Ordem da fila"
          className="flex rounded-xl border border-tpc-border bg-tpc-surface p-1"
        >
          {['Por chegada', 'Prioridade primeiro'].map((label, i) => (
            <button
              key={label}
              disabled={busy}
              aria-pressed={data.priority === Boolean(i)}
              onClick={() => {
                if (data.priority !== Boolean(i)) toggle()
              }}
              className="min-h-10 rounded-lg px-3 text-[13px] text-[#bbb] aria-pressed:bg-[#302020] aria-pressed:text-[#ffaba1]"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="my-5 grid gap-4 xl:grid-cols-2">
        {groups.map(({ label, rows }) => (
          <section
            key={label}
            className="min-w-0 rounded-xl border border-tpc-border bg-tpc-surface"
          >
            <h2 className="flex items-center gap-3 border-b border-tpc-border p-4 font-medium">
              {label}
              <span className="font-mono text-xs text-[#aaa]">{rows.length}</span>
            </h2>
            {!rows.length && (
              <p className="px-4 py-7 text-[13px] text-[#999]">
                {label === 'Na fila'
                  ? 'Registre a chegada para incluir o veículo na fila.'
                  : 'Nenhum veículo nesta etapa.'}
              </p>
            )}
            {rows.map((d, i) => {
              const v = d.appointment!
              return (
                <button
                  key={d.id}
                  onClick={() => open(d.id)}
                  className="flex w-full items-center gap-3 border-b border-tpc-border px-4 py-4 text-left last:border-none hover:bg-tpc-elevated"
                >
                  {rows === queue && <span className="font-mono text-lg text-[#aaa]">{i + 1}</span>}
                  <span className="min-w-0 flex-1">
                    <strong className="block font-medium [overflow-wrap:anywhere]">
                      {d.client} · {d.vehicle}
                      {d.plate && (
                        <span className="whitespace-nowrap"> · {formatCrmPlate(d.plate)}</span>
                      )}
                    </strong>
                    <span className="block text-[13px] text-[#aaa] [overflow-wrap:anywhere]">
                      {d.service} · {v.technician?.name ?? 'Sem técnico'}{v.durationMinutes && ' · ' + v.durationMinutes + ' min'}
                    </span>
                    {v.priorityReason && (
                      <span className="block text-xs text-[#ffb98c] [overflow-wrap:anywhere]">
                        Prioridade · {v.priorityReason}
                      </span>
                    )}
                    {v.completedAt && (
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#60d4a1]">
                        {durationLabel(v.startedAt, v.completedAt) && (
                          <span className="font-mono">
                            Duração {durationLabel(v.startedAt, v.completedAt)}
                          </span>
                        )}
                        {v.completionTags?.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-tpc-border bg-tpc-elevated px-2 py-0.5 text-[10px] text-[#ccc]"
                          >
                            {tag}
                          </span>
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-xs text-[#ccc]">
                    {v.arrivedAt ? clock(v.arrivedAt) : (v.time ?? 'Livre')}
                  </span>
                  <Icon name="arrow" />
                </button>
              )
            })}
          </section>
        ))}
      </div>
      <h2 className="font-medium">Reservas do painel de pontos</h2>
      <p className="my-2 text-[13px] text-[#aaa]">
        Consulta separada da fila presencial. Registrar uma chegada no CRM não movimenta pontos.
      </p>
      {data.requests.length ? (
        data.requests.map((r) => (
          <p key={r.protocol} className="border-t border-tpc-border py-3">
            {r.protocol} · {r.service.name} · {r.slot === 'MANHA' ? 'Manhã' : 'Tarde'} · {r.status}
          </p>
        ))
      ) : (
        <p className="text-[13px] text-[#999]">Nenhuma reserva neste dia.</p>
      )}
    </>
  )
}
