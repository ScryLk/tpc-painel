'use client'

import { useEffect, useMemo, useState } from 'react'

import { useApi } from '@/lib/api/client'
import {
  button,
  input,
  primary,
  today,
  type AgendaMarker,
  type AgendaMarkerColor,
  type AgendaMonthSummary,
} from './sales-model'

import { formatMonthTitle, monthCells, shiftMonth, WEEKDAYS } from './calendar-model'

const MARKER_COLORS: {
  id: AgendaMarkerColor
  label: string
  dot: string
  pill: string
}[] = [
  {
    id: 'red',
    label: 'Urgente',
    dot: 'bg-[#e1261c]',
    pill: 'border-[#e1261c]/40 bg-[#e1261c]/15 text-[#ff8b83]',
  },
  {
    id: 'yellow',
    label: 'Atenção',
    dot: 'bg-[#ffb800]',
    pill: 'border-[#ffb800]/40 bg-[#ffb800]/15 text-[#ffd166]',
  },
  {
    id: 'green',
    label: 'Confirmado',
    dot: 'bg-[#22e07a]',
    pill: 'border-[#22e07a]/40 bg-[#22e07a]/15 text-[#60d4a1]',
  },
  {
    id: 'blue',
    label: 'Evento',
    dot: 'bg-[#699ffe]',
    pill: 'border-[#699ffe]/40 bg-[#699ffe]/15 text-[#9bc0ff]',
  },
  {
    id: 'purple',
    label: 'Técnico',
    dot: 'bg-[#b29dff]',
    pill: 'border-[#b29dff]/40 bg-[#b29dff]/15 text-[#cbbdff]',
  },
]

const markerStyle = (color: string) =>
  MARKER_COLORS.find((c) => c.id === color) ?? MARKER_COLORS[0]!

export function formatLongDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y!, (m ?? 1) - 1, d!)
  return date
    .toLocaleDateString('pt-BR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
    .replace(/^./, (c) => c.toUpperCase())
}

interface AgendaCalendarProps {
  selectedDay: string
  onSelectDay: (day: string) => void
  markers: AgendaMarker[]
  revision: number
  onChanged: () => void
}

export function AgendaCalendar({
  selectedDay,
  onSelectDay,
  markers,
  revision,
  onChanged,
}: AgendaCalendarProps) {
  const api = useApi()
  const todayStr = today()
  const [viewMonth, setViewMonth] = useState(() => selectedDay.slice(0, 7))
  const [summary, setSummary] = useState<AgendaMonthSummary | null>(null)
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [color, setColor] = useState<AgendaMarkerColor>('red')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  // Sincroniza o mês exibido se o dia selecionado mudar para outro mês (ex: botão Hoje).
  useEffect(() => {
    const m = selectedDay.slice(0, 7)
    if (m !== viewMonth) setViewMonth(m)
  }, [selectedDay])

  useEffect(() => {
    const ctrl = new AbortController()
    api
      .get<AgendaMonthSummary>('/admin/crm/agenda/month?month=' + viewMonth, ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setSummary(res)
      })
      .catch(() => {
        /* mantém último resumo */
      })
    return () => ctrl.abort()
  }, [api, viewMonth, revision])

  const cells = useMemo(() => monthCells(viewMonth), [viewMonth])

  async function addMarker(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim() || saving) return
    setSaving(true)
    setErr('')
    try {
      await api.post('/admin/crm/agenda/markers', {
        day: selectedDay,
        title: title.trim(),
        color,
        ...(note.trim() ? { note: note.trim() } : {}),
      })
      setTitle('')
      setNote('')
      setAdding(false)
      onChanged()
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Não foi possível salvar o marcador.')
    } finally {
      setSaving(false)
    }
  }

  async function removeMarker(id: string) {
    setErr('')
    try {
      await api.del('/admin/crm/agenda/markers/' + id)
      onChanged()
    } catch {
      setErr('Não foi possível remover o marcador.')
    }
  }

  return (
    <aside className="rounded-xl border border-tpc-border bg-tpc-surface p-3">
      {/* Cabeçalho do mês */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => setViewMonth((m) => shiftMonth(m, -1))}
            className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-tpc-border bg-tpc-elevated text-[#ccc] transition hover:border-tpc-border-strong hover:text-tpc-text"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() => setViewMonth((m) => shiftMonth(m, 1))}
            className="flex size-11 cursor-pointer items-center justify-center rounded-lg border border-tpc-border bg-tpc-elevated text-[#ccc] transition hover:border-tpc-border-strong hover:text-tpc-text"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 6l6 6-6 6" />
            </svg>
          </button>
        </div>

        <h2 className="text-sm font-semibold tracking-tight text-tpc-text">
          {formatMonthTitle(viewMonth)}
        </h2>

        <button
          type="button"
          onClick={() => {
            setViewMonth(todayStr.slice(0, 7))
            onSelectDay(todayStr)
          }}
          className="cursor-pointer rounded-lg border border-tpc-border-strong bg-tpc-elevated px-2.5 py-1 text-xs font-medium text-[#ddd] transition hover:bg-tpc-elevated-2"
        >
          Hoje
        </button>
      </div>

      {/* Dias da semana */}
      <div className="mb-1.5 grid grid-cols-7 gap-y-1">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="py-1 text-center font-mono text-xs uppercase tracking-wide text-tpc-text-secondary"
          >
            {w}
          </div>
        ))}
      </div>

      {/* Grade de dias */}
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((cell, idx) => {
          if (!cell.day) {
            return <div key={'empty-' + idx} className="h-12" aria-hidden />
          }
          const info = summary?.days[cell.day]
          const totalScheduled = (info?.appointments ?? 0) + (info?.requests ?? 0)
          const dayMarkers = info?.markers ?? []
          const isSelected = cell.day === selectedDay
          const isToday = cell.day === todayStr

          const tooltipParts: string[] = []
          if (info?.appointments) tooltipParts.push(`${info.appointments} visita(s)`)
          if (info?.requests) tooltipParts.push(`${info.requests} reserva(s)`)
          if (dayMarkers.length) tooltipParts.push(`${dayMarkers.length} marcador(es)`)

          return (
            <button
              key={cell.day}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              aria-label={[formatLongDay(cell.day!), ...tooltipParts].join(' · ')}
              type="button"
              title={tooltipParts.length ? tooltipParts.join(' · ') : undefined}
              onClick={() => onSelectDay(cell.day!)}
              className={
                'relative flex h-12 cursor-pointer flex-col items-center justify-between rounded-lg border p-1.5 text-xs transition ' +
                (isSelected
                  ? 'border-tpc-red bg-tpc-red/15 font-semibold text-tpc-text'
                  : isToday
                    ? 'border-tpc-border-strong bg-tpc-elevated text-tpc-text hover:border-tpc-red/50'
                    : 'border-transparent bg-transparent text-[#ccc] hover:border-tpc-border hover:bg-tpc-elevated/60')
              }
            >
              <span className="font-mono text-[12px] leading-none">{cell.num}</span>

              <div className="flex items-center gap-0.5">
                {totalScheduled > 0 && (
                  <span
                    className={
                      'rounded px-1 font-mono text-xs leading-tight ' +
                      (isSelected
                        ? 'bg-tpc-red text-white'
                        : 'bg-tpc-elevated-2 text-tpc-text')
                    }
                  >
                    {totalScheduled}
                  </span>
                )}
                {dayMarkers.slice(0, 3).map((mk) => (
                  <span
                    key={mk.id}
                    className={'h-1.5 w-1.5 rounded-full ' + markerStyle(mk.color).dot}
                  />
                ))}
              </div>
            </button>
          )
        })}
      </div>

      {/* Legenda compacta */}
      <div className="mt-3 flex items-center justify-between border-t border-tpc-border pt-3 text-xs text-tpc-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="rounded bg-tpc-elevated-2 px-1 font-mono text-xs text-tpc-text">
            N
          </span>
          Visitas/reservas
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-tpc-red" />
          <span className="h-1.5 w-1.5 rounded-full bg-tpc-yellow" />
          <span className="h-1.5 w-1.5 rounded-full bg-tpc-green" />
          Marcadores
        </span>
      </div>

      {/* Seção de marcadores do dia */}
      <div className="mt-4 border-t border-tpc-border pt-4">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="font-mono text-xs font-semibold uppercase tracking-[0.05em] text-tpc-text-secondary">
            Marcadores do dia
          </h3>
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v)
              setErr('')
            }}
            className="cursor-pointer text-xs font-medium text-[#ff8b83] hover:underline"
          >
            {adding ? 'Cancelar' : '+ Adicionar'}
          </button>
        </div>

        {adding && (
          <form
            onSubmit={(e) => void addMarker(e)}
            className="mb-3 space-y-2.5 rounded-lg border border-tpc-border bg-tpc-elevated p-3"
          >
            <input
              type="text"
              value={title}
              maxLength={60}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Dinamômetro reservado, Feriado, Equipe reduzida"
              className={input + ' text-[13px]'}
            />
            <div className="flex flex-wrap gap-1.5">
              {MARKER_COLORS.map((c) => {
                const active = color === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    className={
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition ' +
                      (active
                        ? c.pill
                        : 'border-tpc-border bg-tpc-surface text-[#aaa] hover:text-tpc-text')
                    }
                  >
                    <span className={'h-2 w-2 rounded-full ' + c.dot} />
                    {c.label}
                  </button>
                )
              })}
            </div>
            <input
              type="text"
              value={note}
              maxLength={240}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Observação opcional"
              className={input + ' text-[13px]'}
            />
            {err && <p className="text-xs text-[#ff998d]">{err}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className={button + ' min-h-8 px-2.5 text-xs'}
              >
                Fechar
              </button>
              <button
                type="submit"
                disabled={saving || !title.trim()}
                className={primary + ' min-h-8 px-3 text-xs'}
              >
                {saving ? 'Salvando…' : 'Salvar marcador'}
              </button>
            </div>
          </form>
        )}

        {!adding && err && <p className="mb-2 text-xs text-[#ff998d]">{err}</p>}

        {markers.length === 0 ? (
          <p className="text-xs text-[#888]">
            Nenhum marcador neste dia. Adicione lembretes, bloqueios ou avisos para a equipe.
          </p>
        ) : (
          <ul className="space-y-2">
            {markers.map((mk) => {
              const st = markerStyle(mk.color)
              return (
                <li
                  key={mk.id}
                  className={
                    'flex items-start justify-between gap-2 rounded-lg border px-2.5 py-2 ' +
                    st.pill
                  }
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <span className={'h-2 w-2 shrink-0 rounded-full ' + st.dot} />
                      <span className="truncate">{mk.title}</span>
                    </div>
                    {mk.note && (
                      <p className="mt-0.5 text-xs opacity-85 [overflow-wrap:anywhere]">
                        {mk.note}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remover marcador ${mk.title}`}
                    onClick={() => void removeMarker(mk.id)}
                    className="shrink-0 cursor-pointer rounded px-1 text-xs opacity-70 transition hover:opacity-100"
                  >
                    ✕
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </aside>
  )
}
