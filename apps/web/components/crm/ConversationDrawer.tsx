'use client'

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { crmConversationLabels, crmMessageChannels, crmMessageKinds, type CrmConversationSummary, type CrmMessageChannel, type CrmMessageKind } from '@tpc/lib/business'
import { useApi } from '@/lib/api/client'
import { CrmCheckbox } from './CrmCheckbox'
import { CrmSelect } from './CrmSelect'
import { Icon } from './Icon'
import { formatLeadDate } from './leads'
import { button, input, primary, dealProtocol } from './sales-model'

type Entry = { id: string; kind: CrmMessageKind; channel: CrmMessageChannel; body: string; expectsReply: boolean; createdAt: string; actorName: string | null }
type Conversation = {
  deal: { client: string; number: number; vehicle: string }
  summary: CrmConversationSummary
  version: number
  items: Entry[]
  next: { beforeAt: string; beforeNumber: number } | null
}

export function ConversationBadge({ summary }: { summary?: CrmConversationSummary }) {
  if (!summary || summary.status === 'NONE') return null
  const color = summary.status === 'REPLY' ? 'border-[#81423d] bg-[#2a1715] text-[#ff9a8f]' : summary.status === 'WAITING' ? 'border-[#675231] bg-[#231d13] text-[#dec492]' : 'border-tpc-border text-[#aaa]'
  return <span className={'grid max-w-full justify-self-start gap-0.5 rounded-md border px-2 py-1 text-xs ' + color}>
    <span>{crmConversationLabels[summary.status]}</span>
    {summary.since && <span><span className="sr-only">Desde </span>{formatLeadDate(summary.since)}</span>}
  </span>
}

export function ConversationDrawer({ id, close, changed }: { id: string; close: () => void; changed: (summary: CrmConversationSummary) => void }) {
  const api = useApi()
  const path = '/admin/crm/' + id + '/conversation'
  const dialog = useRef<HTMLDialogElement>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const offset = useRef<number | null>(null)
  const lock = useRef(false)
  const attempt = useRef<{ signature: string; id: string } | null>(null)
  const [data, setData] = useState<Conversation>()
  const [kind, setKind] = useState<Exclude<CrmMessageKind, 'SYSTEM'>>('INBOUND')
  const [channel, setChannel] = useState<CrmMessageChannel>('WHATSAPP')
  const [body, setBody] = useState('')
  const [expectsReply, setExpectsReply] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    api.get<Conversation>(path, controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) setError('Não foi possível carregar a conversa. Atualize para tentar novamente.')
    })
    return () => controller.abort()
  }, [api, path])
  useLayoutEffect(() => {
    const el = scroll.current
    if (!el) return
    el.scrollTop = offset.current === null ? el.scrollHeight : el.scrollHeight - offset.current
    offset.current = null
  }, [data])

  async function reload(notify = false) {
    const result = await api.get<Conversation>(path)
    setData(result)
    if (notify) changed(result.summary)
  }

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    setFeedback('')
    try { await action() }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível concluir a operação.') }
    finally { lock.current = false; setBusy(false) }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!body.trim() || !data) return
    const message = { kind, channel: kind === 'NOTE' ? 'INTERNAL' : channel, body: body.trim(), expectsReply: kind === 'HUMAN' && expectsReply }
    const signature = JSON.stringify(message)
    if (attempt.current?.signature !== signature) attempt.current = { signature, id: crypto.randomUUID() }
    const messageId = attempt.current.id
    void run(async () => {
      await api.post(path + '/messages', { id: messageId, ...message })
      setBody('')
      setExpectsReply(false)
      attempt.current = null
      setFeedback('Registro salvo.')
      await reload(true)
    })
  }

  function older() {
    if (!data?.next) return
    const query = new URLSearchParams({ beforeAt: data.next.beforeAt, beforeNumber: String(data.next.beforeNumber) })
    void run(async () => {
      const page = await api.get<Conversation>(path + '?' + query)
      if (scroll.current) offset.current = scroll.current.scrollHeight - scroll.current.scrollTop
      setData(current => current && ({ ...page, items: [...page.items, ...current.items.filter(i => !page.items.some(p => p.id === i.id))] }))
    })
  }

  const closed = data?.summary.status === 'CLOSED'
  return <dialog ref={dialog} aria-labelledby="conversation-title" onCancel={e => { if (busy) e.preventDefault() }} onClose={e => { if (!e.currentTarget.open) close() }} className="m-0 ml-auto h-dvh max-h-none w-full max-w-[540px] border-l border-tpc-border-strong bg-[#090909] text-sm text-tpc-text backdrop:bg-black/70">
    <div className="flex h-full min-h-0 flex-col">
      <header className="shrink-0 border-b border-tpc-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="conversation-title" className="font-semibold">Conversa</h2>
          <div className="flex gap-1">
            <button className={button} disabled={busy} aria-label="Atualizar conversa" onClick={() => void run(() => reload(true))}><Icon name="refresh" /></button>
            <button className={button} disabled={busy} aria-label="Fechar conversa" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
          </div>
        </div>
        {data && <div className="mt-2 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0"><p className="font-mono text-xs text-[#aaa]">{dealProtocol(data.deal.number)}</p><p className="font-semibold [overflow-wrap:anywhere]">{data.deal.client}</p><p className="text-xs text-[#bbb]">{data.deal.vehicle}</p></div>
          <ConversationBadge summary={data.summary} />
        </div>}
      </header>
      <div className="crm-scroll min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4" ref={scroll} aria-label="Histórico da conversa" tabIndex={0}>
        {!data && !error && <p role="status" className="text-[#aaa]">Carregando conversa…</p>}
        {data?.next && <button className={button + ' w-full'} disabled={busy} onClick={older}>Carregar mensagens anteriores</button>}
        {data?.items.length === 0 && <p className="text-[#aaa]">Nenhuma mensagem registrada. Registre o primeiro contato abaixo.</p>}
        {data?.items.map(item => <article key={item.id} className={'max-w-[95%] rounded-xl border p-3 ' + (item.kind === 'HUMAN' ? 'ml-auto border-[#61322e] bg-[#241513]' : item.kind === 'NOTE' ? 'border-[#5f5030] bg-[#211b10]' : item.kind === 'SYSTEM' ? 'mx-auto border-tpc-border bg-tpc-surface text-[#aaa]' : 'border-tpc-border bg-tpc-elevated')}>
          <div className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-[#bbb]"><strong className="text-[#ddd]">{crmMessageKinds[item.kind]}</strong><span>{crmMessageChannels[item.channel]}</span></div>
          <p className="mt-2 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{item.body}</p>
          <p className="mt-2 text-xs text-[#aaa]">{item.actorName && item.actorName + ' · '}{formatLeadDate(item.createdAt)}{item.expectsReply && ' · Solicitou retorno'}</p>
        </article>)}
      </div>
      <div className="crm-scroll max-h-[52dvh] shrink-0 overflow-y-auto border-t border-tpc-border p-4">
        {error && <p role="alert" className="mb-2 text-[#ff998d]">{error}</p>}
        {feedback && <p role="status" className="mb-2 text-[#60d4a1]">{feedback}</p>}
        {data && <form className="grid gap-2" onSubmit={submit}>
          <p className="text-xs text-[#aaa]">Registre contatos realizados e anotações da equipe. Os registros não enviam mensagens externas.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <CrmSelect ariaLabel="Tipo de registro" value={kind} onChange={value => { setKind(value as typeof kind); setExpectsReply(false) }} options={Object.entries(crmMessageKinds).filter(([value]) => value !== 'SYSTEM').map(([value, label]) => ({ value, label }))} />
            {kind !== 'NOTE' && <CrmSelect ariaLabel="Canal" value={channel} onChange={v => setChannel(v as CrmMessageChannel)} options={Object.entries(crmMessageChannels).filter(([value]) => value !== 'INTERNAL').map(([value, label]) => ({ value, label }))} />}
          </div>
          <label className="grid gap-1 text-xs text-[#ccc]">Mensagem ou nota<textarea value={body} onChange={e => setBody(e.target.value)} className={input + ' min-h-20 resize-y'} rows={3} maxLength={5000} required disabled={busy} /></label>
          {kind === 'HUMAN' && <CrmCheckbox checked={expectsReply} onChange={e => setExpectsReply(e.target.checked)} disabled={busy} label="Aguardar decisão do cliente" />}
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => void run(async () => {
              try { await api.post(path + '/state', { version: data.version, closed: !closed }) }
              catch (err) { await reload(true); throw err }
              await reload(true)
            })}>{closed ? 'Reabrir conversa' : 'Marcar como resolvida'}</button>
            <button className={primary} type="submit" disabled={busy || !body.trim()}>{busy ? 'Registrando…' : 'Registrar mensagem'}</button>
          </div>
        </form>}
      </div>
    </div>
  </dialog>
}
