'use client'

import { useRef, useState, type FormEvent } from 'react'
import { crmLossLabels, crmModalityLabels, crmFileLabels, datedQueue } from '@tpc/lib/business'
import { CrmSelect } from './CrmSelect'
import { Icon } from './Icon'
import { approvals, button, input, primary } from './sales-model'

export const proposalFilters = {
  all: 'Todas as propostas',
  DRAFT: 'Rascunho',
  SENT: 'Aguardando cliente',
  ACCEPTED: 'Aceite confirmado',
  DECLINED: 'Recusado pelo cliente',
  EXPIRED: 'Vencido',
  REVIEW: 'A conferir',
  expiring: 'Vence em até 2 dias',
  'no-expiry': 'Sem validade definida',
  none: 'Sem orçamento',
}
export const approvalFilters = { all: 'Todas as liberações', pending: 'Aguardando aprovação', released: 'Liberada', standard: 'Dispensada', rejected: 'Negada', review: 'A conferir' }
export const lossFilters = { all: 'Todos os motivos', ...crmLossLabels }
export const modalityFilters = { all: 'Todas as modalidades', ...crmModalityLabels }
export const fileFilters = { all: 'Todas as situações de arquivo', ...crmFileLabels }
export const emptyCommercial = { approvalStatus: 'all', quoteStatus: 'all', lossReason: 'all', modality: 'all', fileStatus: 'all' }
export type CommercialFilters = typeof emptyCommercial & { minCents?: number; maxCents?: number }

export type SalesFilterValues = {
  filter: string
  commercial: CommercialFilters
  order: string
  waitHours: number
}

const filterOptions = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }))
const responsibleFilters = { all: 'Todas as oportunidades', mine: 'Sob minha responsabilidade', unassigned: 'Sem responsável', approval: approvals.PENDING }
const commercialFields = [
  { key: 'approvalStatus', label: 'Liberação interna', ariaLabel: 'Filtrar liberação interna', options: approvalFilters },
  { key: 'quoteStatus', label: 'Proposta', ariaLabel: 'Filtrar proposta', options: proposalFilters },
  { key: 'lossReason', label: 'Motivo de perda', ariaLabel: 'Filtrar motivos de perda', options: lossFilters },
  { key: 'modality', label: 'Modalidade', ariaLabel: 'Filtrar modalidade', options: modalityFilters },
  { key: 'fileStatus', label: 'Situação do arquivo', ariaLabel: 'Filtrar situação do arquivo', options: fileFilters },
] as const

const fieldClass = 'grid min-w-0 gap-1.5 text-xs text-[#bbb]'

export function SalesFilters({ queue, values, onApply }: {
  queue: string
  values: SalesFilterValues
  onApply: (values: SalesFilterValues) => void
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(values)
  const [minDraft, setMinDraft] = useState('')
  const [maxDraft, setMaxDraft] = useState('')
  const [error, setError] = useState('')
  const count = Object.values(values.commercial).filter(value => value !== 'all' && value !== undefined).length
    + Number(values.filter !== 'all')
    + Number(!datedQueue(queue) && values.order !== 'recent')
    + Number(queue === 'waiting' && values.waitHours > 0)

  function open() {
    setDraft(values)
    setMinDraft(values.commercial.minCents === undefined ? '' : (values.commercial.minCents / 100).toFixed(2))
    setMaxDraft(values.commercial.maxCents === undefined ? '' : (values.commercial.maxCents / 100).toFixed(2))
    setError('')
    modal.current?.showModal()
  }

  function reset() {
    setDraft({ filter: 'all', commercial: { ...emptyCommercial }, order: 'recent', waitHours: 0 })
    setMinDraft('')
    setMaxDraft('')
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const toCents = (value: string) => value.trim() ? Math.round(Number(value.replace(',', '.')) * 100) : undefined
    const minCents = toCents(minDraft)
    const maxCents = toCents(maxDraft)
    if ([minCents, maxCents].some(value => value !== undefined && (!Number.isSafeInteger(value) || value < 0 || value > 100000000)) || (minCents !== undefined && maxCents !== undefined && minCents > maxCents)) {
      setError('Confira os valores mínimo e máximo.')
      return
    }
    onApply({ ...draft, commercial: { ...draft.commercial, minCents, maxCents } })
    modal.current?.close()
  }

  return <>
    <button type="button" title="Filtros" data-highlighted={count > 0 || undefined} aria-haspopup="dialog" className={button + (count ? ' border-[#a33931] bg-[#25110f] text-[#ff9289]' : '')} onClick={open}>
      <Icon name="sliders" /> <span className="sales-filter-label">Filtros</span>
      {count > 0 && <span className="rounded-full bg-[#53221d] px-1.5 font-mono text-xs text-[#ffb6ac]">{count}</span>}
    </button>
    <dialog ref={modal} aria-labelledby="sales-filters-title" className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-[560px] overflow-hidden rounded-xl border border-tpc-border-strong bg-[#101010] text-sm text-tpc-text backdrop:bg-black/70">
      <form onSubmit={submit} className="flex max-h-[calc(100dvh_-_2rem)] flex-col">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-tpc-border px-4 py-3">
          <h2 id="sales-filters-title" className="font-semibold">Filtros do funil</h2>
          <button type="button" className={button} aria-label="Fechar filtros" onClick={() => modal.current?.close()}><Icon name="close" /></button>
        </header>
        <div className="crm-scroll min-h-0 space-y-4 overflow-y-auto overscroll-contain p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className={fieldClass}>
              <span>Responsável e aprovação</span>
              <CrmSelect ariaLabel="Filtrar oportunidades" value={draft.filter} options={filterOptions(responsibleFilters)} onChange={filter => setDraft(prev => ({ ...prev, filter }))} />
            </div>
            {!datedQueue(queue) && <div className={fieldClass}>
              <span>Ordenação</span>
              <CrmSelect ariaLabel="Ordenar oportunidades" value={draft.order} options={[{ value: 'recent', label: 'Mais recentes' }, { value: 'deadline', label: 'Por prazo' }]} onChange={order => setDraft(prev => ({ ...prev, order }))} />
            </div>}
            {queue === 'waiting' && <div className={fieldClass}>
              <span>Tempo aguardando cliente</span>
              <CrmSelect ariaLabel="Tempo aguardando cliente" value={String(draft.waitHours)} options={[{ value: '0', label: 'Qualquer tempo' }, { value: '24', label: 'Há 24 h ou mais' }, { value: '48', label: 'Há 48 h ou mais' }]} onChange={value => setDraft(prev => ({ ...prev, waitHours: Number(value) }))} />
            </div>}
          </div>
          <div className="grid gap-3 border-t border-tpc-border pt-4 sm:grid-cols-2">
            {commercialFields.map(field => <div key={field.key} className={fieldClass}>
              <span>{field.label}</span>
              <CrmSelect ariaLabel={field.ariaLabel} value={draft.commercial[field.key]} options={filterOptions(field.options)} onChange={value => setDraft(prev => ({ ...prev, commercial: { ...prev.commercial, [field.key]: value } }))} />
            </div>)}
          </div>
          <div className="grid gap-3 border-t border-tpc-border pt-4 sm:grid-cols-2">
            <label className={fieldClass}>Valor mínimo (R$)<input className={input} value={minDraft} onChange={event => setMinDraft(event.target.value)} inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="Sem mínimo" /></label>
            <label className={fieldClass}>Valor máximo (R$)<input className={input} value={maxDraft} onChange={event => setMaxDraft(event.target.value)} inputMode="decimal" pattern="[0-9]+([.,][0-9]{1,2})?" placeholder="Sem máximo" /></label>
            {error && <p role="alert" className="text-xs text-[#ff9289] sm:col-span-2">{error}</p>}
          </div>
        </div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-tpc-border p-4">
          <button className={button} type="button" onClick={reset}>Restaurar padrões</button>
          <button className={primary} type="submit">Aplicar filtros</button>
        </footer>
      </form>
    </dialog>
  </>
}
