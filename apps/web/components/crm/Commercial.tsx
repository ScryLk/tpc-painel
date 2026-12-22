'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import type { CrmOverview, Metric, OpenStage } from '@tpc/lib/business'
import { Icon } from './Icon'
import { stages } from './sales-model'
import { accumulated, comparison, display, metrics, shortDate } from './overview-model'

const colors = {
  QUALIFY: '#ff7164',
  EVALUATE: '#b29dff',
  QUOTE: '#edb94f',
  SENT: '#699ffe',
  NEGOTIATE: '#6bcdd2',
}

export function Commercial({
  data,
  metric: key,
  select,
}: {
  data: CrmOverview
  metric: Metric
  select: (key: Metric) => void
}) {
  const first = data.series[0]!,
    last = data.series.at(-1)!
  const open = Object.values(data.stages).reduce((sum, n) => sum + n, 0)
  const largest = Math.max(1, ...Object.values(data.stages))
  return (
    <>
      <div
        className="col-span-full grid min-w-0 grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4"
        role="group"
        aria-label="Indicadores comerciais"
      >
        {(Object.keys(metrics) as Metric[]).map((k) => {
          const { current, previous } = accumulated(data.series, k).at(-1)!
          const active = key === k
          return (
            <button
              type="button"
              key={k}
              onClick={() => select(k)}
              aria-pressed={active}
              aria-controls="commercial-chart"
              title={metrics[k].description}
              className={
                'flex min-w-0 flex-col gap-2 rounded-xl border p-3 text-left transition-colors sm:p-4 lg:p-5 ' +
                (active
                  ? 'border-[#a33931] bg-gradient-to-br from-[#25110f] to-tpc-surface'
                  : 'border-tpc-border bg-tpc-surface hover:border-tpc-border-strong')
              }
            >
              <span className="flex w-full items-center justify-between gap-1 text-xs text-[#ccc] sm:text-[13px]">
                {metrics[k].title}
                <span className={active ? 'text-[#ff786e]' : 'text-[#aaa]'}>
                  <Icon name={metrics[k].icon} size={17} />
                </span>
              </span>
              <strong
                className={
                  'max-w-full font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] ' +
                  (k === 'amount' ? 'text-lg sm:text-xl xl:text-2xl' : 'text-2xl sm:text-[28px]')
                }
              >
                {display(k, current)}
              </strong>
              <span
                className={
                  'mt-auto text-xs tabular-nums ' +
                  (!previous || previous === current
                    ? 'text-[#aaa]'
                    : current > previous
                      ? 'text-[#67dcb0]'
                      : 'text-[#ff897e]')
                }
              >
                {comparison(current, previous)}
              </span>
            </button>
          )
        })}
      </div>
      <section
        id="commercial-chart"
        className="min-w-0 rounded-xl border border-tpc-border bg-tpc-surface p-4 sm:p-5"
      >
        <h2 className="text-base font-semibold tracking-tight">Evolução comercial</h2>
        <p className="mt-1 text-xs text-[#aaa]">
          {metrics[key].title} · acumulado de {shortDate(first.day)} a {shortDate(last.day)}
          {' · '}Comparação de {shortDate(first.previousDay)} a {shortDate(last.previousDay)}
        </p>
        <Trend key={data.period + key} metric={key} data={data} />
      </section>
      <section className="flex min-w-0 flex-col rounded-xl border border-tpc-border bg-tpc-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight">Funil de vendas</h2>
          <Link
            href="/admin/crm?view=funil"
            className="inline-flex items-center gap-1.5 text-xs text-[#ff9289] hover:underline"
          >
            Ver funil <Icon name="arrow" size={14} />
          </Link>
        </div>
        <p className="mb-4 mt-1 text-xs text-[#aaa]">
          {open.toLocaleString('pt-BR')}{' '}
          {open === 1 ? 'oportunidade em aberto' : 'oportunidades em aberto'} agora
        </p>
        <ul className="flex flex-1 flex-col justify-between gap-3">
          {(Object.keys(colors) as OpenStage[]).map((stage) => (
            <li key={stage}>
              <div className="mb-1.5 flex justify-between gap-3 text-[13px] text-[#ccc]">
                <span>{stages[stage]}</span>
                <span className="font-medium tabular-nums text-tpc-text">{data.stages[stage]}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#222]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: (100 * data.stages[stage]) / largest + '%',
                    background: colors[stage],
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Trend({ metric, data }: { metric: Metric; data: CrmOverview }) {
  const gradient = useId()
  const points = accumulated(data.series, metric)
  const [hover, setHover] = useState<number>()
  const last = points.length - 1
  const i = Math.min(hover ?? last, last)
  const active = points[i]!
  const peak = Math.max(points[last]!.current, points[last]!.previous)
  if (!peak)
    return (
      <div className="flex min-h-56 flex-col items-center justify-center gap-2 text-center text-[13px] text-[#aaa]">
        <Icon name={metrics[metric].icon} size={22} />
        <p className="text-tpc-text">Sem movimento nos dois períodos</p>
        <p>{metrics[metric].description}</p>
      </div>
    )
  const steps = Math.min(4, metric === 'amount' ? 4 : peak)
  const max = Math.ceil(peak / steps) * steps
  const x = (index: number) => (100 * (index + 1)) / points.length
  const y = (v: number) => 100 - (100 * v) / max
  const line = (column: 'current' | 'previous') =>
    'M 0 100 ' + points.map((row, n) => 'L ' + x(n) + ' ' + y(row[column])).join(' ')
  const labels = Array.from(new Set([0, Math.floor(last / 3), Math.ceil((2 * last) / 3), last]))
  const valueText =
    shortDate(active.day) +
    ' · ' +
    display(metric, active.current) +
    ' · anterior ' +
    shortDate(active.previousDay) +
    ' · ' +
    display(metric, active.previous)
  return (
    <>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs tabular-nums text-[#ccc]">
        <span className="inline-flex items-center gap-2">
          <span className="w-4 border-t-2 border-[#ff675c]" />
          {shortDate(active.day)} · {display(metric, active.current)}
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 border-t-2 border-dashed border-[#999]" />
          Anterior {shortDate(active.previousDay)} · {display(metric, active.previous)}
        </span>
      </div>
      <div className="mt-6 flex gap-3 pb-6 text-xs tabular-nums text-[#aaa]">
        <div className="relative flex h-36 flex-col justify-between text-right sm:h-40">
          {Array.from({ length: steps + 1 }, (_, n) => (
            <span key={n} className="leading-[0]">
              {((max - (n * max) / steps) / (metric === 'amount' ? 100 : 1)).toLocaleString(
                'pt-BR',
                { notation: 'compact', maximumFractionDigits: 2 },
              )}
            </span>
          ))}
        </div>
        <div
          className="relative flex-1 cursor-crosshair touch-pan-y"
          role="slider"
          aria-label={'Acumulado por dia · ' + metrics[metric].title}
          tabIndex={0}
          aria-valuemin={1}
          aria-valuemax={points.length}
          aria-valuenow={i + 1}
          aria-valuetext={valueText}
          onPointerMove={track}
          onPointerDown={track}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse') setHover(undefined)
          }}
          onBlur={() => setHover(undefined)}
          onKeyDown={(e) => {
            if (e.key === 'Home') setHover(0)
            else if (e.key === 'End') setHover(last)
            else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setHover(Math.max(0, i - 1))
            else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setHover(Math.min(last, i + 1))
            else return
            e.preventDefault()
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#ff574b" stopOpacity=".24" />
                <stop offset="1" stopColor="#ff574b" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {Array.from({ length: steps + 1 }, (_, n) => (
              <path
                key={n}
                d={'M0 ' + (n * 100) / steps + ' H100'}
                stroke="#262626"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={line('current') + ' L100 100 Z'} fill={'url(#' + gradient + ')'} />
            <path
              d={line('previous')}
              fill="none"
              stroke="#979797"
              strokeWidth="1.5"
              strokeDasharray="4 5"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={line('current')}
              fill="none"
              stroke="#ff675c"
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            aria-hidden
            className="absolute inset-y-0 border-l border-dashed border-white/20"
            style={{ left: x(i) + '%' }}
          >
            <span
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#161616] bg-[#ff675c]"
              style={{ top: y(active.current) + '%' }}
            />
          </div>
          {labels.map((n) => (
            <span
              key={n}
              className="absolute top-full mt-2"
              style={{
                left: x(n) + '%',
                transform: 'translateX(-' + (n === last ? 100 : 50) + '%)',
              }}
            >
              {shortDate(points[n]!.day)}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs text-[#aaa]">{metrics[metric].description}</p>
    </>
  )
  function track(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    setHover(
      Math.max(
        0,
        Math.min(last, Math.round(((event.clientX - rect.left) * points.length) / rect.width) - 1),
      ),
    )
  }
}
