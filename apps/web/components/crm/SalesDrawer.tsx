'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { useApi } from '@/lib/api/client'
import { crmLossLabels, crmQuoteLabels, crmQuoteReleased, crmQuoteStatus, canBookWorkshop, crmModalityLabels, crmFileLabels, fileProgress, crmReservationLabels } from '@tpc/lib/business'
import { Icon } from './Icon'
import { CrmSelect } from './CrmSelect'
import { CrmCheckbox } from './CrmCheckbox'
import { CrmDateInput } from './CrmDateInput'
import { CrmTimeInput } from './CrmTimeInput'
import { ReservationFields } from './ReservationFields'
import { CustomerVehicleFields } from './CustomerVehicleFields'
import { formatCrmPhone } from './phone'
import { formatCrmPlate } from './plate'
import { formatLeadDate, type LeadListItem } from './leads'
import {
  button,
  clock,
  COMPLETION_TAGS,
  dateLabel,
  deliveries,
  durationLabel,
  dealProtocol,
  input,
  money,
  primary,
  quoteApprovalLabel,
  visitLabel,
  stages,
  validVehicle,
  type Detail,
  type Person,
  type Quote,
  type Team,
} from './sales-model'

export type Panel =
  | { kind: 'team' }
  | { kind: 'create'; lead?: LeadListItem; walkIn?: boolean; plannedDay?: string }
  | { kind: 'detail'; id: string }
  | { kind: 'reserve'; id: string }
type Props = {
  panel: Panel
  team: Team
  agenda: boolean
  close: () => void
  saved: (id?: string) => void
  openConversation?: (id: string) => void
}
const muted = 'text-[13px] leading-5 text-[#aaa]'
const card = 'grid min-w-0 gap-3 rounded-xl border border-tpc-border bg-tpc-surface p-4'
function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-[13px] text-[#ccc]">
      {title}
      {children}
    </label>
  )
}
function Members({
  people,
  name,
  initial,
  optional = false,
}: {
  people: Person[]
  name: string
  initial?: string
  optional?: boolean
}) {
  const options = [
    ...(optional ? [{ value: '', label: name === 'assigneeId' ? 'Sem responsável' : 'Sem definição' }] : []),
    ...people.map((p) => ({ value: p.id, label: p.name })),
  ]
  return (
    <CrmSelect
      name={name}
      defaultValue={initial ?? ''}
      required={!optional}
      placeholder={optional ? 'Sem definição' : 'Selecione a pessoa'}
      options={options}
    />
  )
}
function Section({
  title,
  children,
  expanded,
}: {
  title: string
  children: ReactNode
  expanded?: boolean
}) {
  return (
    <details open={expanded} className="group border-t border-tpc-border py-1">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-md py-3 font-medium [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        {title}
        <span className="text-[#aaa] transition-transform group-open:rotate-180"><Icon name="chevron" size={15} /></span>
      </summary>
      <div className="grid gap-3 pb-4">{children}</div>
    </details>
  )
}

export function SalesDrawer({ panel, team, agenda, close, saved, openConversation }: Props) {
  const api = useApi()
  const ref = useRef<HTMLDialogElement>(null)
  const [id] = useState(() => crypto.randomUUID())
  const [detail, setDetail] = useState<Detail>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [slotRevision, setSlotRevision] = useState(0)
  const [slotError, setSlotError] = useState(false)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const path = panel.kind === 'detail' || panel.kind === 'reserve' ? '/admin/crm/' + panel.id : null
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  useEffect(() => {
    if (!path) return
    const controller = new AbortController()
    setLoading(true)
    api
      .get<Detail>(path, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setDetail(data)
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError('Falha ao consultar a ficha. Atualize antes de continuar.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [api, path, revision])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current || loading) return
    const form = event.currentTarget
    const data = new FormData(form)
    const str = (name: string) => String(data.get(name) ?? '').trim()
    const action = form.dataset.action
    setError('')
    setSlotError(false)
    setMessage('')
    lock.current = true
    setBusy(true)
    try {
      if (panel.kind === 'team') {
        await api.put('/admin/crm/team', {
          revision: team.revision,
          thomasId: str('thomasId') || null,
          secretaryIds: data.getAll('secretaryIds'),
        })
        saved()
      } else if (panel.kind === 'create') {
        if (!validVehicle({ brand: str('brand'), model: str('model'), year: str('year') })) {
          throw Error('Abra o campo Veículo e confirme a marca, o modelo e o ano.')
        }
        const result = await api.post<{ id: string }>('/admin/crm', {
          id,
          ...Object.fromEntries(data),
          assigneeId: str('assigneeId') || null,
          year: Number(str('year')),
          phone: str('phone') === '+55' ? null : str('phone'),
          leadId: panel.lead?.id,
          walkIn: !!panel.walkIn,
          plannedDay: panel.plannedDay,
          plannedTime: str('plannedTime') || undefined,
        })
        saved(result.id)
      } else if (detail && path) {
        let payload: Record<string, unknown> = Object.fromEntries(data)
        if (action === 'quote') {
          const cents = (name: string) => Math.round(Number(str(name).replace(',', '.')) * 100)
          const priceCents = cents('price'),
            discountCents = cents('discount')
          if (
            !Number.isSafeInteger(priceCents) ||
            !Number.isSafeInteger(discountCents) ||
            discountCents >= priceCents
          )
            throw Error('Confira o valor e o desconto.')
          payload = { priceCents, discountCents, special: data.has('special'), validUntil: str('validUntil') || null }
        }
        if (action === 'schedule' || action === 'reserve')
          payload = {
            day: str('day'),
            time: str('time') || null,
            technicianId: str('technicianId') || null,
            durationMinutes: Number(str('durationMinutes')),
            status: str('status'),
          }
        if (action === 'assign') payload = { assigneeId: str('assigneeId') || null }
        if (action === 'task-plan') payload = {
          taskId: str('taskId') || undefined,
          assigneeId: str('assigneeId') || null,
          schedule: { title: str('title'), day: str('day'), time: str('time') },
        }
        if (action === 'task-done') payload = {
          taskId: str('taskId'), result: str('result'),
          ...(data.has('planNext') ? { next: { title: str('nextTitle'), day: str('nextDay'), time: str('nextTime') } } : {}),
        }
        if (action === 'task-cancel') payload = { taskId: str('taskId'), reason: str('reason') }
        if (action === 'quote') payload.scope = str('scope')
        if (action === 'priority') payload.reason = str('reason') || null
        if (action === 'cancel') payload = { reason: str('reason'), keepInterest: data.has('keepInterest') }
        if (action === 'report' || action === 'won' || action === 'review-quote') payload.confirmed = data.has('confirmed')
        if (action === 'finish') {
          const tags = data
            .getAll('tags')
            .map((v) => String(v).trim())
            .filter(Boolean)
          const note = str('note')
          payload = {
            ...(tags.length ? { tags } : {}),
            ...(note ? { note } : {}),
          }
        }
        await api.post(path + '/actions', { version: detail.version, action, ...payload })
        window.dispatchEvent(new Event('tpc-crm-task-changed'))
        setMessage(
          action === 'report'
            ? 'Autorização registrada. Confira abaixo o estado do aviso.'
            : 'Alteração registrada.',
        )
        setDetail(undefined)
        setRevision((n) => n + 1)
        saved(detail.id)
      }
    } catch (e) {
      if (action === 'reserve' || action === 'schedule') {
        setSlotRevision(value => value + 1)
        setSlotError(e instanceof Error && ('code' in e ? e.code === 'CRM_SLOT_TAKEN' : e.message.includes('horário foi ocupado')))
      }
      setError(e instanceof Error ? e.message : 'Não foi possível concluir.')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function form(action: string, label: string, fields?: ReactNode, highlight = false) {
    return (
      <form data-action={action} onSubmit={submit} className="grid min-w-0 gap-3">
        {fields}
        <button className={highlight ? primary : button} aria-label={label} type="submit">
          {label}
        </button>
      </form>
    )
  }

  const lead = panel.kind === 'create' ? panel.lead : null
  const title =
    panel.kind === 'team'
      ? 'Equipe comercial'
      : panel.kind === 'create'
        ? panel.walkIn
          ? 'Chegada sem reserva'
          : panel.plannedDay
            ? 'Visita em ' + dateLabel(panel.plannedDay)
            : 'Nova oportunidade'
        : panel.kind === 'reserve' ? 'Reservar visita' : 'Ficha da oportunidade'
  return (
    <dialog
      ref={ref}
      aria-labelledby="sales-title"
      onCancel={(e) => {
        if (busy) e.preventDefault()
      }}
      onClose={(e) => {
        if (!e.currentTarget.open) close()
      }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[520px] border-l border-tpc-border-strong bg-[#090909] text-sm text-tpc-text backdrop:bg-black/70"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-tpc-border px-5 py-3">
          <h2 className="font-medium" id="sales-title">
            {title}
          </h2>
          <button
            className="grid size-10 place-items-center rounded-lg hover:bg-tpc-elevated"
            aria-label="Fechar ficha"
            disabled={busy}
            onClick={() => ref.current?.close()}
          >
            <Icon name="close" size={20} />
          </button>
        </header>
        {(error || message || busy) && (
          <div className="border-b border-tpc-border px-5 py-3 text-[13px]">
            {error ? (
              <div role="alert" className="text-[#ffa097]">
                {error}{' '}
                {path && !slotError && (
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setError('')
                      setRevision((n) => n + 1)
                    }}
                  >
                    Atualizar ficha
                  </button>
                )}
              </div>
            ) : (
              <p role="status">{busy ? 'Salvando…' : message}</p>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6 [overflow-wrap:anywhere]">
          <fieldset disabled={busy || loading} className="grid min-w-0 gap-4">
            {panel.kind === 'team' &&
              form(
                'team',
                'Salvar vínculos',
                <>
                  <p className={muted}>
                    Somente o responsável pela aprovação pode aprovar ou recusar orçamentos. A
                    secretaria pode registrar uma autorização externa com justificativa.
                  </p>
                  <Field title="Responsável pela aprovação">
                    <Members
                      name="thomasId"
                      people={team.people}
                      initial={team.thomasId ?? ''}
                      optional
                    />
                  </Field>
                  <fieldset className={card}>
                    <legend>Secretaria</legend>
                    {team.people.map((p) => (
                      <CrmCheckbox key={p.id} name="secretaryIds" value={p.id} label={p.name} defaultChecked={team.secretaryIds.includes(p.id)} />
                    ))}
                  </fieldset>
                  <p className={muted}>
                    {team.alertReady
                      ? 'Remetente do WhatsApp configurado.'
                      : 'WhatsApp pendente de configuração. Os avisos ficarão na fila.'}
                  </p>
                </>,
                true,
              )}
            {panel.kind === 'create' &&
              form(
                'create',
                panel.walkIn
                  ? 'Registrar chegada'
                  : panel.plannedDay
                    ? 'Agendar visita'
                    : lead
                      ? 'Criar ou abrir oportunidade'
                      : 'Criar oportunidade',
                <>
                  {lead && (
                    <p className={muted}>
                      Se este lead já estiver no funil, a ficha existente será aberta sem
                      alterações.
                    </p>
                  )}
                  {panel.plannedDay && (
                    <Field title="Hora prevista (opcional)">
                      <CrmTimeInput name="plannedTime" ariaLabel="Hora prevista" />
                    </Field>
                  )}
                  <CustomerVehicleFields lead={lead} />
                  {!panel.walkIn && !panel.plannedDay && <Field title="Modalidade">
                    <CrmSelect name="modality" ariaLabel="Modalidade" defaultValue="WORKSHOP" required options={Object.entries(crmModalityLabels).map(([value, label]) => ({ value, label }))} />
                  </Field>}
                  <Field title="Serviço">
                    <CrmSelect
                      name="service"
                      required
                      placeholder="Selecione o serviço"
                      options={[
                        'Reprogramação de injeção',
                        'Conserto de módulos',
                        'Diagnóstico automotivo',
                        'Serviço especial',
                        'Outro serviço',
                      ].map((s) => ({ value: s, label: s }))}
                    />
                  </Field>
                  <Field title="Responsável pela próxima ação">
                    <Members name="assigneeId" people={team.people} initial={team.me} optional />
                  </Field>
                  <Field title="Observações internas">
                    <textarea
                      name="notes"
                      className={input}
                      maxLength={1500}
                      rows={3}
                      defaultValue={lead?.messagePreview}
                    />
                  </Field>
                </>,
                true,
              )}
            {loading && !detail && <p role="status">Carregando ficha…</p>}
            {detail && (panel.kind === 'reserve' ? <ReservePanel key={detail.version} d={detail} team={team} form={form} slotRevision={slotRevision} /> : (
              <>
                {openConversation && <button type="button" className={button + " w-full"} onClick={() => openConversation(detail.id)}><Icon name="reply" /> Abrir conversa</button>}
                <DealActions key={detail.version} d={detail} team={team} agenda={agenda} form={form} slotRevision={slotRevision} />
              </>
            ))}
          </fieldset>
        </div>
      </div>
    </dialog>
  )
}

function QuoteSummary({ q, team, current = false }: { q: Quote; team: Team; current?: boolean }) {
  const state = crmQuoteStatus(q, team.today)
  return (
    <article className={card}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">Orçamento {current ? 'atual · ' : ''}v{q.revision}</h3>
        <strong className="font-mono">{money(q.priceCents - q.discountCents)}</strong>
      </div>
      <p className="whitespace-pre-wrap">{q.scope}</p>
      <p className={muted}>
        {q.author.name} · {money(q.priceCents)} · Desconto de {money(q.discountCents)}
        {q.special ? ' · Serviço especial' : ''}
      </p>
      <dl className="grid gap-2 rounded-lg border border-tpc-border bg-[#101010] p-3 text-[13px]">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <dt className="text-[#aaa]">Liberação interna</dt>
          <dd className="font-medium text-[#edc98b]">{quoteApprovalLabel(q)}</dd>
        </div>
        {q.decisionBy && <div className="text-xs text-[#aaa]"><dt className="sr-only">Decisão interna</dt><dd>{q.decisionBy.name}{q.decidedAt && ' · ' + formatLeadDate(q.decidedAt)}</dd></div>}
        <div className="flex flex-wrap items-center justify-between gap-1">
          <dt className="text-[#aaa]">Proposta ao cliente</dt>
          <dd className={state === 'ACCEPTED' ? 'font-medium text-[#60d4a1]' : ['EXPIRED', 'DECLINED', 'REVIEW'].includes(state) ? 'font-medium text-[#ff9289]' : 'font-medium text-tpc-text'}>{crmQuoteLabels[state]}</dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1">
          <dt className="text-[#aaa]">Validade</dt>
          <dd>{q.validUntil ? dateLabel(q.validUntil) : 'Sem data definida'}</dd>
        </div>
        {q.sentAt && <div className="text-xs text-[#aaa]"><dt className="inline">Enviado em </dt><dd className="inline">{formatLeadDate(q.sentAt)}</dd></div>}
        {q.acceptedAt && <div className="text-xs text-[#aaa]"><dt className="inline">Aceite registrado em </dt><dd className="inline">{formatLeadDate(q.acceptedAt)}</dd></div>}
        {q.declinedAt && <div className="text-xs text-[#aaa]"><dt className="inline">Recusa registrada em </dt><dd className="inline">{formatLeadDate(q.declinedAt)}{q.declineReason && ' · ' + q.declineReason}</dd></div>}
        {q.supersededAt && <div className="text-xs text-[#aaa]"><dt className="inline">Substituído em </dt><dd className="inline">{formatLeadDate(q.supersededAt)}</dd></div>}
      </dl>
      {state === 'REVIEW' && <p className="text-[13px] text-[#edc98b]">Confira o envio, o aceite e a liberação desta versão antes de prosseguir.</p>}
      {state === 'EXPIRED' && <p className="text-[13px] text-[#ff9289]">Crie uma nova versão para registrar um novo envio ou aceite.</p>}
      {q.justification && <p className={muted}>{q.justification}</p>}
      {q.alert && (
        <p className="text-[13px]">
          Aviso ao responsável ·{' '}
          {q.alert.state === 'QUEUED' && !team.alertReady
            ? 'Aguardando configuração do WhatsApp'
            : deliveries[q.alert.state]}
        </p>
      )}
    </article>
  )
}

function LossFields() {
  const [selected, setSelected] = useState('')
  return <>
    <Field title="Motivo da perda">
      <CrmSelect name="reason" ariaLabel="Motivo da perda" required value={selected} onChange={setSelected} options={Object.entries(crmLossLabels).filter(([value]) => value !== 'LEGACY').map(([value, label]) => ({ value, label }))} />
    </Field>
    <Field title={selected === 'OTHER' ? 'Detalhe do motivo (obrigatório)' : 'Observação (opcional)'}>
      <textarea name="detail" className={input} maxLength={500} minLength={selected === 'OTHER' ? 3 : undefined} required={selected === 'OTHER'} rows={3} />
    </Field>
  </>
}

type ActionForm = (
  action: string,
  label: string,
  fields?: ReactNode,
  highlight?: boolean,
) => ReactNode
function TaskControls({ d, team, form }: { d: Detail; team: Team; form: ActionForm }) {
  const task = d.tasks?.[0]
  const [planNext, setPlanNext] = useState(false)
  const day = task ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date(task.dueAt)) : team.today
  const time = task ? clock(task.dueAt) : '14:00'
  const late = task && new Date(task.dueAt).getTime() < Date.now()
  return (
    <div className={card}>
      <h3 className="font-semibold">Próximo retorno</h3>
      {task ? (
        <div className="grid gap-1.5">
          <p className="font-medium">{task.title}</p>
          <p className={late ? 'text-sm text-[#ff9289]' : muted}>
            {late ? 'Atrasado · ' : ''}{formatLeadDate(task.dueAt)}
          </p>
          {task.originalDueAt !== task.dueAt && <p className={muted}>Prazo original · {formatLeadDate(task.originalDueAt)}</p>}
        </div>
      ) : <p className={muted}>Nenhum retorno programado.</p>}
      {d.assignee?.id !== team.me && form('assign', 'Assumir oportunidade',
        <input type="hidden" name="assigneeId" value={team.me} />)}
      <Section title={task ? 'Reagendar ou editar retorno' : 'Programar próximo retorno'} expanded={!task}>
        {form('task-plan', task ? 'Salvar retorno' : 'Programar retorno', <>
          {task && <input type="hidden" name="taskId" value={task.id} />}
          <Field title="Próxima ação">
            <input name="title" className={input} required minLength={3} maxLength={160} defaultValue={task?.title} placeholder="Ex.: Ligar para confirmar orçamento" />
          </Field>
          <Field title="Responsável">
            <Members name="assigneeId" people={team.people} initial={d.assignee?.id} optional />
          </Field>
          <div className="grid gap-2 sm:grid-cols-2">
            <Field title="Data do retorno"><CrmDateInput name="day" ariaLabel="Data do retorno" defaultValue={day} required /></Field>
            <Field title="Hora do retorno"><CrmTimeInput name="time" ariaLabel="Hora do retorno" defaultValue={time} required /></Field>
          </div>
        </>, true)}
      </Section>
      {task && <>
        <Section title="Concluir retorno" expanded>
          {form('task-done', 'Registrar resultado', <>
            <input type="hidden" name="taskId" value={task.id} />
            <Field title="Resultado do contato"><textarea name="result" className={input} required minLength={3} maxLength={500} rows={3} placeholder="Ex.: Cliente pediu retorno amanhã." /></Field>
            <CrmCheckbox name="planNext" label="Programar outro retorno" checked={planNext} onChange={event => setPlanNext(event.target.checked)} />
            {planNext && <>
              <Field title="Próxima ação"><input name="nextTitle" className={input} required minLength={3} maxLength={160} /></Field>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field title="Data do próximo retorno"><CrmDateInput name="nextDay" ariaLabel="Data do próximo retorno" defaultValue={team.today} required /></Field>
                <Field title="Hora do próximo retorno"><CrmTimeInput name="nextTime" ariaLabel="Hora do próximo retorno" defaultValue="14:00" required /></Field>
              </div>
            </>}
          </>, true)}
        </Section>
        <Section title="Cancelar retorno">
          {form('task-cancel', 'Cancelar retorno', <>
            <input type="hidden" name="taskId" value={task.id} />
            <Field title="Motivo do cancelamento"><textarea name="reason" className={input} required minLength={3} maxLength={300} rows={2} /></Field>
          </>)}
        </Section>
      </>}
    </div>
  )
}

function agendaPath(d: Detail) {
  return '/admin/agenda?day=' + d.appointment?.day + '&deal=' + d.id
}

function ReservePanel({ d, team, form, slotRevision }: { d: Detail; team: Team; form: ActionForm; slotRevision: number }) {
  const quote = d.quotes[0]
  const visit = d.appointment
  return <>
    <div className={card}>
      <p className="text-xs text-[#ff9289]">{dealProtocol(d.number)} · {crmModalityLabels[d.modality]}</p>
      <h3 className="text-xl font-semibold">{d.client}</h3>
      <p>{d.vehicle}{d.plate && ' · ' + formatCrmPlate(d.plate)}</p>
      <p className={muted}>{d.service}</p>
      {quote && <p className="text-sm text-[#60d4a1]">{money(quote.priceCents - quote.discountCents)} · Orçamento v{quote.revision} · {crmQuoteLabels[crmQuoteStatus(quote, team.today)]}</p>}
    </div>
    {canBookWorkshop(d) ? form('reserve','Registrar reserva',<ReservationFields team={team} dealId={d.id} visit={visit} revision={slotRevision} commercial />,true) : visit && visit.status !== 'CANCELLED' ? (
      <div className={card}>
        <h3 className="font-semibold text-[#60d4a1]">Reserva registrada · {crmReservationLabels[visit.status]}</h3>
        <p>{dateLabel(visit.day)} · {visit.time ?? 'Sem horário fixo'}{visit.durationMinutes && ' · ' + visit.durationMinutes + ' min'}</p>
        <p className={muted}>{visit.technician?.name ?? 'Sem técnico definido'}</p>
        <Link href={agendaPath(d)} className={primary}>Abrir na agenda da oficina <Icon name="arrow" /></Link>
        <Link href={'/admin/crm?view=funil&deal=' + d.id} className={button}>Abrir ficha comercial</Link>
      </div>
    ) : <p className="text-sm text-[#edc98b]">Confira a liberação, o aceite, a modalidade e o interesse do cliente antes de reservar.</p>}
  </>
}

function FileControls({ d, form }: { d: Detail; form: ActionForm }) {
  const status = d.fileStatus
  const next = status ? fileProgress[fileProgress.indexOf(status) + 1] : undefined
  const labels = { WAITING_FILE:'Aguardar arquivo', RECEIVED:'Registrar recebimento', ANALYSIS:'Iniciar análise', DELIVERED:'Registrar entrega' }
  const quote = d.quotes[0]
  const canAdvance = next && (next !== 'DELIVERED' || (d.stage === 'WON' && quote?.state === 'ACCEPTED' && crmQuoteReleased(quote)))
  return <div className={card}>
    <h3 className="font-semibold">Atendimento por arquivo</h3>
    <p className="text-sm text-[#ddd]">{status ? crmFileLabels[status] : 'Situação a conferir'}</p>
    {d.stage !== 'LOST' && next && (canAdvance ? form('file-status', labels[next], <input type="hidden" name="status" value={next} />, true) : <p className={muted}>Registre o aceite do orçamento antes da entrega do arquivo.</p>)}
  </div>
}

function DealActions({
  d,
  team,
  form,
  agenda,
  slotRevision,
}: {
  d: Detail
  team: Team
  form: ActionForm
  agenda: boolean
  slotRevision: number
}) {
  const q = d.quotes[0],
    previousVisit = d.appointment,
    v = previousVisit?.status === 'CANCELLED' ? null : previousVisit
  const thomas = team.thomasId === team.me,
    secretary = team.secretaryIds.includes(team.me)
  const quotePeople = team.people.filter(
    (p) => p.id === team.thomasId || team.secretaryIds.includes(p.id),
  )
  const active = !['LOST', 'WON'].includes(d.stage)
  const quoteState = q ? crmQuoteStatus(q, team.today) : null
  const released = q ? crmQuoteReleased(q) : false
  const needsReview = !!q && q.state === 'REVIEW'
  const canSchedule = d.modality === 'WORKSHOP' && (d.stage === 'WON' ? (canBookWorkshop(d) || (!!v && !!q?.acceptedAt && q.state === 'ACCEPTED' && released)) : (!!v || !needsReview))
  const canResume = d.modality === 'WORKSHOP' && d.stage === 'WON' && !v && !d.bookingInterest && q?.state === 'ACCEPTED' && released
  const reason = (title: string, minLength = 5, maxLength = 300) => (
    <Field title={title}>
      <textarea
        className={input}
        required
        name="reason"
        minLength={minLength}
        maxLength={maxLength}
      />
    </Field>
  )
  const confirm = (title: string) => (
    <CrmCheckbox name="confirmed" label={title} required />
  )
  const [copied, setCopied] = useState('')
  const schedule = d.stage !== 'LOST' && d.modality === 'WORKSHOP' && (
    <Section title="Agenda da oficina" expanded={agenda || d.stage === 'WON' || !!v}>
      {previousVisit?.status === 'CANCELLED' && <p className={muted}>Última visita cancelada em {dateLabel(previousVisit.day)} · {previousVisit.cancelReason}{d.bookingInterest ? ' · Interesse em reagendar' : ' · Interesse a confirmar'}</p>}
      {canResume && form('resume-interest', 'Confirmar interesse em reagendar', reason('Confirmação do interesse', 3), true)}
      {v && (
        <p className="leading-relaxed text-[#ccc]">
          {dateLabel(v.day)} · {v.time ? 'Previsão às ' + v.time : 'Sem horário fixo'} ·{' '}
          {v.technician?.name ?? 'Técnico a definir'}
          {v.durationMinutes && ' · ' + v.durationMinutes + ' min'}
          {' · ' + crmReservationLabels[v.status]}
          {v.arrivedAt && ' · Chegou às ' + clock(v.arrivedAt)}
          {v.priorityReason && ' · Prioridade por ' + v.priorityReason}
        </p>
      )}
      {!v?.arrivedAt && (
        <>
          {form('arrive', 'Registrar chegada agora', undefined, true)}
          {!canSchedule && <p className="text-[13px] text-[#edc98b]">Confira o orçamento e o aceite antes de reservar uma visita para esta venda.</p>}
          {v?.status === 'PENDING' && form('confirm-visit', 'Confirmar reserva', undefined, true)}
          {canSchedule && form(
            d.stage === 'WON' ? 'reserve' : 'schedule',
            v ? 'Reagendar visita' : 'Registrar reserva',
            <ReservationFields team={team} dealId={d.id} visit={v} revision={slotRevision} commercial={d.stage === 'WON'} />,
          )}
        </>
      )}
      {v && !v.startedAt && (
        <>
          {v.arrivedAt &&
            form(
              'start',
              'Iniciar atendimento',
              <Field title="Quem vai atender?">
                <Members name="technicianId" people={team.people} initial={v.technician?.id} />
              </Field>,
              true,
            )}
          {v.priorityReason
            ? form('priority', 'Remover prioridade')
            : form('priority', 'Marcar prioridade', reason('Motivo da prioridade'))}
        </>
      )}
      {v?.startedAt &&
        !v.completedAt &&
        form(
          'finish',
          'Concluir atendimento',
          <div className="grid gap-2.5 rounded-lg border border-tpc-border bg-tpc-elevated p-3">
            <span className="font-mono text-xs uppercase tracking-wide text-[#aaa]">
              Intercorrências / complexidade (opcional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {COMPLETION_TAGS.map((tag) => (
                <label
                  key={tag}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-tpc-border bg-tpc-surface px-2.5 py-1 text-xs text-[#ccc] has-[:checked]:border-tpc-red has-[:checked]:bg-tpc-red/15 has-[:checked]:text-tpc-text focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-white"
                >
                  <input type="checkbox" name="tags" value={tag} className="sr-only" />
                  <span>{tag}</span>
                </label>
              ))}
            </div>
            <input
              name="note"
              maxLength={300}
              placeholder="Observação técnica de conclusão (opcional)"
              className={input + ' text-[13px]'}
            />
          </div>,
          true,
        )}
      {v?.completedAt && (
        <div className="space-y-1.5 rounded-lg border border-[#22e07a]/30 bg-[#22e07a]/5 p-3">
          <p className="text-xs font-medium text-[#60d4a1]">
            Concluído em {formatLeadDate(v.completedAt)}
            {durationLabel(v.startedAt, v.completedAt)
              ? ` · Duração real: ${durationLabel(v.startedAt, v.completedAt)}`
              : ''}
          </p>
          {!!v.completionTags?.length && (
            <div className="flex flex-wrap gap-1">
              {v.completionTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-tpc-border bg-tpc-surface px-2 py-0.5 text-xs text-[#ccc]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
          {v.completionNote && <p className="text-xs text-[#bbb]">{v.completionNote}</p>}
        </div>
      )}
      {v && !v.completedAt && (
        <Section title="Cancelar atendimento">
          {form('cancel', 'Confirmar cancelamento', <>{reason('Motivo', 3)}<CrmCheckbox name="keepInterest" label="Cliente ainda tem interesse em reagendar" /></>)}
        </Section>
      )}
    </Section>
  )
  return (
    <>
      <div>
        <p className="mb-1 text-[13px] text-[#ff9086]">{dealProtocol(d.number)} · {stages[d.stage]}</p>
        <h3 className="text-2xl font-semibold tracking-tight">{d.client?.trim() || dealProtocol(d.number)}</h3>
        <p className="mt-1">
          {d.vehicle} · {d.service}
        </p>
        <p className="mt-1 text-xs font-medium text-[#ff9289]">{crmModalityLabels[d.modality]}</p>
        {d.plate && <p className={muted}>Placa · {formatCrmPlate(d.plate)}</p>}
        <p className={muted}>E-mail · {d.email || 'Não informado'}</p>
        <p className={muted}>Telefone · {formatCrmPhone(d.phone) || 'Não informado'}</p>
        {d.notes && <p className="mt-3 whitespace-pre-wrap text-[#ccc]">{d.notes}</p>}
        <p className="mt-3 text-xs leading-5 text-[#aaa]">
          Comercial · {d.owner.name}
          <br />
          Responsável · {d.assignee?.name ?? 'Sem responsável'}
        </p>
      </div>
      {active && <TaskControls d={d} team={team} form={form} />}
      {d.garageContext && (d.garageContext.user || d.garageContext.car) && (
        <div className="rounded-xl border border-tpc-border-strong bg-tpc-surface p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs font-semibold uppercase tracking-[0.05em] text-[#60d4a1]">
              Ficha da Garagem vinculada
            </span>
            {d.garageContext.user && (
              <Link
                href={`/admin/usuarios/${d.garageContext.user.id}`}
                className="text-xs font-medium text-[#ff8b83] hover:underline"
              >
                Ver cliente →
              </Link>
            )}
          </div>
          {d.garageContext.car && (
            <div className="mt-2 space-y-1 text-xs text-[#ccc]">
              <p className="font-medium text-tpc-text">
                {d.garageContext.car.brand} {d.garageContext.car.model} ({d.garageContext.car.year}) ·{' '}
                <span className="font-mono">{formatCrmPlate(d.garageContext.car.plate)}</span>
              </p>
              <p className="font-mono text-xs text-[#aaa]">
                Mapa: {d.garageContext.car.mapState}
                {d.garageContext.car.ecuModel ? ` · ECU: ${d.garageContext.car.ecuModel}` : ''}
                {d.garageContext.car.mileage != null
                  ? ` · ${d.garageContext.car.mileage.toLocaleString('pt-BR')} km`
                  : ''}
                {d.garageContext.car.modificationsCount > 0
                  ? ` · ${d.garageContext.car.modificationsCount} mod(s)`
                  : ''}
              </p>
            </div>
          )}
        </div>
      )}
      {agenda && schedule}
      {d.modality === 'FILE' ? <FileControls d={d} form={form} /> : <div className="grid gap-2 rounded-lg border border-tpc-border bg-tpc-surface px-3 py-2.5 text-[13px]">
        <div className="flex items-center justify-between gap-2"><span className="text-[#aaa]">Agenda da oficina</span><span className="text-right font-medium">{visitLabel(previousVisit)}</span></div>
        {agenda ? <Link href={'/admin/crm?view=funil&deal=' + d.id} className="text-xs text-[#ff9289] hover:underline">Abrir no funil comercial →</Link> : v && <Link href={agendaPath(d)} className="text-xs text-[#ff9289] hover:underline">Ver na agenda →</Link>}
      </div>}
      {['QUALIFY', 'EVALUATE', 'QUOTE'].includes(d.stage) && !v && (!q || q.state === 'DRAFT') && (!d.fileStatus || d.fileStatus === 'WAITING_FILE') && <Section title="Alterar modalidade">
        {form('set-modality', 'Salvar modalidade', <Field title="Modalidade de atendimento"><CrmSelect name="modality" ariaLabel="Modalidade de atendimento" defaultValue={d.modality} required options={Object.entries(crmModalityLabels).map(([value, label]) => ({ value, label }))} /></Field>)}
      </Section>}
      {q && <QuoteSummary q={q} team={team} current />}
      {!q && d.stage === 'WON' && <p className="text-[13px] text-[#edc98b]">Venda anterior sem orçamento vinculado. Confira o aceite antes de reservar uma visita.</p>}
      {needsReview && q && d.stage !== 'LOST' && (secretary || thomas) && (
        <Section title="Conferir orçamento anterior" expanded>
          {!released && <p className={muted}>A liberação interna precisa de conferência. Se houver exceções, gere nova versão para registrar a aprovação.</p>}
          {(released || d.stage !== 'WON') && form('review-quote', 'Registrar conferência', <>
            <Field title="Situação confirmada com o cliente">
              <CrmSelect name="decision" ariaLabel="Situação confirmada" required options={
                (d.stage === 'WON' ? ['ACCEPTED'] as const : released ? ['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED'] as const : ['DRAFT'] as const)
                  .map(value => ({ value, label: crmQuoteLabels[value] }))
              } />
            </Field>
            {reason('Evidência da conferência (mínimo 10 caracteres)', 10, 500)}
            {confirm('Conferi as informações da versão atual com o histórico do atendimento.')}
          </>, true)}
        </Section>
      )}
      {active && (
        <>
          {d.stage === 'QUOTE' && q?.approval === 'PENDING' && quoteState === 'DRAFT' && (
            <div className={card}>
              {thomas && (
                <>
                  {form('approve', 'Aprovar orçamento', undefined, true)}
                  {form('reject', 'Recusar orçamento', reason('Motivo da recusa', 5, 500))}
                </>
              )}
              {secretary &&
                team.thomasId &&
                form(
                  'report',
                  'Registrar autorização externa',
                  <>
                    <p className={muted}>
                      Use esta opção se o responsável autorizou o orçamento fora do CRM. Seu nome
                      ficará registrado na decisão.
                    </p>
                    {reason('Como e quando recebeu a autorização? (mínimo de 15 caracteres)', 15, 500)}
                    {confirm('Confirmo que o responsável autorizou esta versão do orçamento.')}
                    <p className="text-[13px] text-[#edc98b]">
                      {team.alertReady
                        ? 'O responsável pela aprovação receberá um aviso pelo WhatsApp.'
                        : 'WhatsApp desativado. O aviso ficará na fila. Avise o responsável diretamente.'}
                    </p>
                  </>,
                  true,
                )}
              {!thomas && (!secretary || !team.thomasId) && (
                <p className={muted}>
                  {team.thomasId
                    ? 'Esta proposta aguarda a análise do responsável.'
                    : 'Ainda não há um responsável pela aprovação configurado.'}
                </p>
              )}
            </div>
          )}
          {q &&
            d.stage === 'QUOTE' &&
            quoteState === 'DRAFT' && released &&
            (secretary || thomas) && (
              <div className={card}>
                <p className={muted}>
                  Envie pelo WhatsApp compartilhado da TPC e registre o envio aqui.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={button + ' flex-1'}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          [
                            'TPC Performance · Orçamento v' + q.revision,
                            d.vehicle,
                            d.service,
                            q.scope,
                            'Total ' + money(q.priceCents - q.discountCents),
                            ...(q.validUntil ? ['Válido até ' + dateLabel(q.validUntil)] : []),
                          ].join('\n'),
                        )
                        setCopied('Orçamento copiado')
                      } catch {
                        setCopied('Não foi possível copiar. Selecione o texto da proposta.')
                      }
                    }}
                  >
                    {copied || 'Copiar orçamento'}
                  </button>
                  {d.phone && (
                    <a
                      href={`https://wa.me/${d.phone.replace(/\D/g, '')}?text=${encodeURIComponent(
                        [
                          `Olá, ${d.client}! Segue o orçamento da TPC Performance (v${q.revision}):`,
                          `Veículo: ${d.vehicle}`,
                          `Serviço: ${d.service}`,
                          `Escopo: ${q.scope}`,
                          `Valor total: ${money(q.priceCents - q.discountCents)}`,
                          ...(q.validUntil ? ['Válido até ' + dateLabel(q.validUntil)] : []),
                        ].join('\n'),
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-[#22e07a]/40 bg-[#22e07a]/15 px-3 text-[13px] font-semibold text-[#60d4a1] transition hover:bg-[#22e07a]/25"
                    >
                      Enviar no WhatsApp
                    </a>
                  )}
                </div>
                {form('sent', 'Registrar envio ao cliente', undefined, true)}
              </div>
            )}
          {d.stage === 'QUALIFY' && form('evaluate', 'Solicitar avaliação técnica')}
          {['QUALIFY', 'EVALUATE', 'QUOTE'].includes(d.stage) && (
            <Section title="Solicitar orçamento" expanded={!q && !agenda}>
              {quotePeople.length ? (
                form(
                  'request',
                  'Encaminhar orçamento',
                  <>
                    <Field title="Responsável">
                      <Members
                        name="assigneeId"
                        people={quotePeople}
                        initial={team.secretaryIds[0]}
                      />
                    </Field>
                    <Field title="Instruções internas">
                      <textarea name="notes" className={input} maxLength={1000} />
                    </Field>
                  </>,
                )
              ) : (
                <p className={muted}>
                  Peça ao administrador para configurar os responsáveis em Equipe.
                </p>
              )}
            </Section>
          )}
          {d.stage === 'SENT' && quoteState === 'SENT' && form('negotiate', 'Iniciar negociação')}
          {['SENT', 'NEGOTIATE'].includes(d.stage) && quoteState === 'SENT' && released &&
            form(
              'won',
              'Registrar aceite do cliente',
              confirm('O cliente aceitou esta versão do orçamento.'),
              true,
            )}
          {['SENT', 'NEGOTIATE'].includes(d.stage) && q?.state === 'SENT' && (
            <Section title="Registrar recusa do cliente">
              {form('decline-quote', 'Registrar recusa', <Field title="Observação da recusa (opcional)"><textarea className={input} name="reason" maxLength={500} rows={3} /></Field>)}
            </Section>
          )}
        </>
      )}
          {(secretary || thomas) && (active || (d.stage === 'WON' && !v && d.fileStatus !== 'DELIVERED')) && (
            <Section
              title={d.stage === 'WON' ? 'Revisar orçamento aceito' : q ? 'Criar nova versão' : 'Elaborar orçamento'}
              expanded={d.stage === 'QUOTE' && !q}
            >
              {form(
                'quote',
                'Salvar orçamento',
                <>
                  <Field title="Serviços incluídos">
                    <textarea
                      name="scope"
                      className={input}
                      required
                      minLength={3}
                      maxLength={1200}
                      defaultValue={q?.scope}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field title="Preço (R$)">
                      <input
                        className={input}
                        name="price"
                        inputMode="decimal"
                        required
                        pattern="[0-9]+([.,][0-9]{1,2})?"
                        defaultValue={q ? q.priceCents / 100 : ''}
                      />
                    </Field>
                    <Field title="Desconto (R$)">
                      <input
                        className={input}
                        name="discount"
                        inputMode="decimal"
                        pattern="[0-9]+([.,][0-9]{1,2})?"
                        defaultValue={q ? q.discountCents / 100 : 0}
                      />
                    </Field>
                  </div>
                  <Field title="Validade (opcional)">
                    <CrmDateInput name="validUntil" ariaLabel="Validade do orçamento" defaultValue={q?.validUntil && q.validUntil >= team.today ? q.validUntil : ''} min={team.today} />
                  </Field>
                  {q && <p className={muted}>Uma nova versão substitui a anterior e exige seu próprio envio e aceite.</p>}
                  <CrmCheckbox name="special" label="Serviço especial" disabled={d.service === 'Serviço especial'} defaultChecked={q?.special || d.service === 'Serviço especial'} />
                  <p className={muted}>
                    Desconto ou serviço especial exige aprovação para esta versão.
                  </p>
                </>,
                true,
              )}
            </Section>
          )}
      {!agenda && schedule}
      {active && (
        <Section title="Alterar responsável">
          {form(
            'assign',
            'Transferir próxima ação',
            <Members name="assigneeId" people={team.people} initial={d.assignee?.id} optional />,
          )}
        </Section>
      )}
      {d.quotes.length > 1 && (
        <Section title="Versões anteriores">
          {d.quotes.slice(1).map((previous) => (
            <QuoteSummary q={previous} team={team} key={previous.id} />
          ))}
        </Section>
      )}
      <Section title="Histórico" expanded>
        {d.events.map((e) => (
          <div key={e.version}>
            <p className="whitespace-pre-wrap">{e.detail}</p>
            <p className={muted}>
              {e.actor.name} · {formatLeadDate(e.createdAt)}
            </p>
          </div>
        ))}
      </Section>
      {d.stage === 'LOST' && (
        <Section title="Reabrir oportunidade" expanded>
          <p className={muted}>O motivo e os dados do encerramento anterior permanecem no histórico.</p>
          {form('reopen', 'Reabrir oportunidade', reason('Motivo da retomada', 3, 500), true)}
        </Section>
      )}
      {active && (
        <Section title="Encerrar sem venda">
          {form('lost', 'Registrar perda', <LossFields />)}
        </Section>
      )}
    </>
  )
}
