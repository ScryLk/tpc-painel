'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type {
  CrmOverview,
  Metric,
  OverviewPeriod,
  TodayVisit,
  Worklist,
  WorkPage,
} from '@tpc/lib/business'
import { useApi } from '@/lib/api/client'
import { Icon } from './Icon'
import { Commercial } from './Commercial'
import { FollowUpsPanel } from './FollowUpsPanel'
import { SalesDrawer, type Panel } from './SalesDrawer'
import { approvals, button, clock, primary, type Team } from './sales-model'
import { shortDate } from './overview-model'
import { leadsPath } from './leads'

const panels = 'min-w-0 rounded-xl border border-tpc-border bg-tpc-surface p-4 sm:p-5'
const row =
  'flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left text-[13px] hover:bg-tpc-elevated'
const link = 'inline-flex items-center gap-1.5 text-xs text-[#ff9289] hover:underline'
const tasks = {
  approval: { title: approvals.PENDING, color: '#ff786e' },
  prepare: { title: 'Orçamentos a elaborar ou revisar', color: '#f2bb63' },
  send: { title: 'Orçamentos prontos para envio', color: '#60d4a1' },
  evaluate: { title: 'Avaliações técnicas', color: '#b29dff' },
  follow: { title: 'Propostas a acompanhar', color: '#6bcdd2' },
}
const statuses = {
  queue: ['Na fila', '#f2bb63'],
  active: ['Em atendimento', '#85afff'],
  expected: ['Previstos', '#ccc'],
  pending: ['Em confirmação', '#f2bb63'],
  done: ['Concluídos', '#60d4a1'],
} as const
const periodOptions: { value: OverviewPeriod; label: string }[] = [
  { value: 'month', label: 'Este mês' },
  { value: '7d', label: 'Últimos 7 dias' },
  { value: '30d', label: 'Últimos 30 dias' },
]

export function Overview({
  firstName,
  initial,
}: {
  firstName: string
  initial: CrmOverview | null
}) {
  const api = useApi()
  const [data, setData] = useState(initial)
  const [metric, setMetric] = useState<Metric>('leads')
  const [period, setPeriod] = useState<OverviewPeriod>('month')
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(!initial)
  const [task, setTask] = useState<Worklist>()
  const [panel, setPanel] = useState<Panel>()
  const [team, setTeam] = useState<Team>()
  const [teamFailed, setTeamFailed] = useState(false)
  const [menu, setMenu] = useState(false)
  const [periodMenu, setPeriodMenu] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const periodRef = useRef<HTMLDivElement>(null)
  const periodTrigger = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const update = () => refresh((n) => n + 1)

  useEffect(() => {
    if (!revision) return
    const ctrl = new AbortController()
    setBusy(true)
    api
      .get<CrmOverview>('/admin/crm/overview?period=' + period, ctrl.signal)
      .then((result) => {
        if (ctrl.signal.aborted) return
        setData(result)
        setFailed(false)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setFailed(true)
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setBusy(false)
      })
    return () => ctrl.abort()
  }, [api, period, revision])

  useEffect(() => {
    if (panel || task || busy) return
    function check() {
      if (!document.hidden) update()
    }
    const timer = window.setInterval(check, 30000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [panel, task, busy])

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (!menu && !periodMenu) return
    function outside(e: Event) {
      if (menu && !menuRef.current?.contains(e.target as Node)) setMenu(false)
      if (periodMenu && !periodRef.current?.contains(e.target as Node)) setPeriodMenu(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [menu, periodMenu])

  async function open(next: Panel) {
    if (menu) trigger.current?.focus()
    setMenu(false)
    request.current?.abort()
    const ctrl = new AbortController()
    request.current = ctrl
    setTeamFailed(false)
    setTeam(undefined)
    setPanel(next)
    try {
      const result = await api.get<Team>('/admin/crm/team', ctrl.signal)
      if (!ctrl.signal.aborted) setTeam(result)
    } catch {
      if (!ctrl.signal.aborted) setTeamFailed(true)
    }
  }
  function close() {
    request.current?.abort()
    setPanel(undefined)
    setTeamFailed(false)
    update()
  }
  const detail = (id: string) => void open({ kind: 'detail', id })
  const current = data && data.period === period ? data : null
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold tracking-[-.04em] lg:text-3xl">Visão geral</h1>
          <p className="mt-1 truncate text-[13px] text-[#aaa]">
            Olá, {firstName}
            {data && ' · Atualizado às ' + clock(data.updatedAt)}
          </p>
        </div>
        <div className="flex max-w-full items-center gap-2">
          <button
            type="button"
            className={button + ' shrink-0'}
            disabled={busy}
            aria-label="Atualizar visão geral"
            onClick={update}
          >
            <span className={busy ? 'motion-safe:animate-spin' : ''}>
              <Icon name="refresh" />
            </span>
          </button>
          <div
            ref={periodRef}
            className="relative shrink-0"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setPeriodMenu(false)
                periodTrigger.current?.focus()
              }
            }}
          >
            <button
              type="button"
              ref={periodTrigger}
              className="inline-flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg border border-tpc-border-strong bg-tpc-elevated px-3 text-[13px] font-medium text-[#ddd] hover:bg-tpc-elevated-2"
              aria-label="Período comercial"
              aria-haspopup="listbox"
              aria-expanded={periodMenu}
              onClick={() => {
                setMenu(false)
                setPeriodMenu((v) => !v)
              }}
            >
              <span>{periodOptions.find((o) => o.value === period)?.label}</span>
              <span
                className={
                  'inline-flex transition-transform duration-150 ' +
                  (periodMenu ? 'rotate-180' : '')
                }
              >
                <Icon name="chevron" size={13} />
              </span>
            </button>
            {periodMenu && (
              <div
                role="listbox"
                aria-label="Período comercial"
                className="absolute right-0 top-full z-20 mt-2 w-44 rounded-xl border border-tpc-border-strong bg-[#161616] p-1 shadow-2xl"
              >
                {periodOptions.map((opt) => {
                  const selected = opt.value === period
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={
                        row +
                        ' justify-between ' +
                        (selected ? 'bg-tpc-elevated font-medium text-tpc-text' : 'text-[#ccc]')
                      }
                      onClick={() => {
                        setPeriodMenu(false)
                        periodTrigger.current?.focus()
                        if (opt.value !== period) {
                          setPeriod(opt.value)
                          setFailed(false)
                          update()
                        }
                      }}
                    >
                      <span>{opt.label}</span>
                      {selected && (
                        <span className="h-1.5 w-1.5 rounded-full bg-tpc-red" aria-hidden />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
          <div
            ref={menuRef}
            className="relative shrink-0"
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setMenu(false)
                trigger.current?.focus()
              }
            }}
          >
            <button
              type="button"
              ref={trigger}
              className={primary + ' px-3'}
              aria-expanded={menu}
              onClick={() => {
                setPeriodMenu(false)
                setMenu(!menu)
              }}
            >
              <Icon name="plus" />
              Novo
              <Icon name="chevron" size={13} />
            </button>
            {menu && (
              <div className="absolute right-0 top-full z-20 mt-2 w-52 rounded-xl border border-tpc-border-strong bg-[#161616] p-1 shadow-2xl">
                <button className={row} onClick={() => void open({ kind: 'create' })}>
                  Nova oportunidade
                </button>
                <button
                  className={row}
                  onClick={() => void open({ kind: 'create', plannedDay: data?.today })}
                  disabled={!data}
                >
                  Nova visita hoje
                </button>
                <button className={row} onClick={() => void open({ kind: 'create', walkIn: true })}>
                  Chegada sem reserva
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      {failed && (
        <p role="alert" className="mb-4 text-sm text-[#ff998d]">
          Não foi possível atualizar os dados. {current && 'Exibindo a última consulta.'}{' '}
          <button className="underline" onClick={update}>
            Tentar novamente
          </button>
        </p>
      )}
      {!current && !failed && (
        <p role="status" className="py-8 text-sm text-[#bbb]">
          Consultando o CRM…
        </p>
      )}
      {current && (
        <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-[minmax(0,1.45fr)_minmax(310px,1fr)]">
          <Commercial data={current} metric={metric} select={setMetric} />
          <Workshop data={current} open={detail} />
          <section className={panels}>
            {task ? (
              <PendingList
                key={task}
                task={task}
                open={detail}
                revision={revision}
                back={() => {
                  setTask(undefined)
                  update()
                }}
              />
            ) : (
              <>
                <h2 className="text-base font-semibold tracking-tight">Pendências</h2>
                <p className="mt-1 text-xs text-[#aaa]">Toda a equipe · agora</p>
                <div className="-mx-2 mt-3 divide-y divide-tpc-border">
                  <Link className={row} href={leadsPath('NEW')}>
                    <TaskLine
                      color="#85afff"
                      title="Leads na triagem"
                      count={current.pending.leads}
                    />
                  </Link>
                  {(Object.keys(tasks) as Worklist[]).map((k) => (
                    <button
                      type="button"
                      className={row + ' disabled:text-[#aaa] disabled:hover:bg-transparent'}
                      key={k}
                      disabled={!current.pending[k]}
                      onClick={() => setTask(k)}
                    >
                      <TaskLine {...tasks[k]} count={current.pending[k]} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
          <FollowUpsPanel open={detail} revision={revision} onChanged={update} />
        </div>
      )}
      {panel && !team && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-5 z-30 mx-auto flex w-fit max-w-full items-center gap-3 rounded-lg border border-tpc-border-strong bg-tpc-elevated p-4 text-sm shadow-xl"
        >
          {teamFailed ? 'Falha ao abrir a ficha.' : 'Abrindo ficha…'}
          <button className="underline" onClick={close}>
            {teamFailed ? 'Fechar' : 'Cancelar'}
          </button>
        </div>
      )}
      {team && panel && (
        <SalesDrawer
          key={panel.kind === 'detail' ? panel.id : panel.kind}
          panel={panel}
          team={team}
          agenda
          close={close}
          saved={(id) => {
            if (id) setPanel({ kind: 'detail', id })
            else close()
          }}
        />
      )}
    </div>
  )
}

function TaskLine({ color, title, count }: { color: string; title: string; count: number }) {
  return (
    <>
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="flex-1">{title}</span>
      <span className="font-medium tabular-nums">{count}</span>
      <span className={count ? 'text-[#aaa]' : 'invisible'}>
        <Icon name="arrow" size={14} />
      </span>
    </>
  )
}

function PendingList({
  task,
  revision,
  open,
  back,
}: {
  task: Worklist
  revision: number
  open: (id: string) => void
  back: () => void
}) {
  const api = useApi()
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState<WorkPage>()
  const [error, setError] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    setPage(undefined)
    setError(false)
    api
      .get<WorkPage>('/admin/crm/worklist?task=' + task + '&offset=' + offset, ctrl.signal)
      .then((result) => {
        if (!ctrl.signal.aborted) setPage(result)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setError(true)
      })
    return () => ctrl.abort()
  }, [api, offset, task, revision, retry])
  return (
    <>
      <button type="button" className={link} onClick={back}>
        <span className="rotate-180">
          <Icon name="arrow" />
        </span>{' '}
        Todas as pendências
      </button>
      <h2 className="mt-2 text-sm font-semibold">{tasks[task].title}</h2>
      {error ? (
        <p role="alert" className="mt-4 text-sm">
          Falha na consulta.{' '}
          <button className="underline" onClick={() => setRetry((n) => n + 1)}>
            Tentar novamente
          </button>
        </p>
      ) : !page ? (
        <p className="py-5 text-sm" role="status">
          Carregando…
        </p>
      ) : (
        <>
          <div className="mt-2 max-h-60 divide-y divide-tpc-border overflow-auto">
            {!page.items.length && (
              <p className="py-4 text-sm text-[#bbb]">Nenhuma pendência nesta página.</p>
            )}
            {page.items.map((item) => (
              <button key={item.id} className={row + ' py-2.5'} onClick={() => open(item.id)}>
                <span className="grid min-w-0 flex-1 gap-1">
                  <strong className="truncate font-medium">
                    {item.client} · {item.vehicle}
                  </strong>
                  <span className="truncate text-xs text-[#bbb]">
                    {item.service} · {item.assignee}
                  </span>
                </span>
                <Icon name="arrow" />
              </button>
            ))}
          </div>
          <div className="flex justify-between">
            {offset > 0 && (
              <button
                className={link + ' min-h-10'}
                onClick={() => setOffset(Math.max(0, offset - 15))}
              >
                Anterior
              </button>
            )}
            {page.next !== null && (
              <button className={link + ' ml-auto min-h-10'} onClick={() => setOffset(page.next!)}>
                Próxima
              </button>
            )}
          </div>
        </>
      )}
    </>
  )
}

function Workshop({ data, open }: { data: CrmOverview; open: (id: string) => void }) {
  const { counts, priority, visits } = data.workshop
  return (
    <section className={panels}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-tight">Oficina hoje</h2>
        <Link href="/admin/agenda" className={link}>
          Ver agenda <Icon name="arrow" size={14} />
        </Link>
      </div>
      <p className="mt-1 text-xs text-[#aaa]">
        {shortDate(data.today)} · {priority ? 'Prioridade primeiro' : 'Ordem de chegada'}
      </p>
      <dl className="mb-2 mt-4 grid grid-cols-2 gap-3 border-b border-tpc-border pb-4 sm:grid-cols-3 xl:grid-cols-5">
        {(Object.keys(statuses) as TodayVisit['status'][]).map((key) => (
          <div key={key}>
            <dt className="text-xs text-[#bbb]">{statuses[key][0]}</dt>
            <dd className="mt-1 text-lg font-medium tabular-nums">{counts[key]}</dd>
          </div>
        ))}
      </dl>
      {!visits.length && (
        <div className="grid min-h-36 place-content-center justify-items-center gap-2 text-center text-[13px] text-[#aaa]">
          <Icon name="car" size={24} />
          <p>Nenhuma visita para hoje.</p>
        </div>
      )}
      <div className="-mx-2 divide-y divide-tpc-border">
        {visits.map((v) => (
          <button
            type="button"
            key={v.id}
            className={row + ' flex-wrap py-2.5'}
            onClick={() => open(v.id)}
          >
            <span className="w-10 text-xs tabular-nums text-[#bbb]">
              {v.arrivedAt ? clock(v.arrivedAt) : v.time || '—'}
            </span>
            <span className="grid min-w-[100px] flex-1">
              <span className="truncate font-medium">{v.vehicle}</span>
              <span className="truncate text-xs text-[#aaa]">{v.client}</span>
            </span>
            <span className="text-xs" style={{ color: statuses[v.status][1] }}>
              {v.priority && v.status === 'queue'
                ? 'Prioridade'
                : v.status === 'done'
                  ? 'Concluído'
                  : v.status === 'expected'
                    ? 'Previsto'
                    : statuses[v.status][0]}
            </span>
            <Icon name="arrow" size={14} />
          </button>
        ))}
      </div>
    </section>
  )
}
