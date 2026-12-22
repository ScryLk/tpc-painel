'use client'

import { useEffect, useRef, useState } from 'react'
import { useApi } from '@/lib/api/client'
import { formatLeadDate } from './leads'
import { dealProtocol, button } from './sales-model'
import { Icon } from './Icon'

type Reminder = {
  id: string
  revision: number
  title: string
  dueAt: string
  reminderReadAt: string | null
  deal: { id: string; number: number; client: string }
}
type Reminders = { unread: number; items: Reminder[] }

export function TaskReminders() {
  const api = useApi()
  const dialog = useRef<HTMLDialogElement>(null)
  const [data, setData] = useState<Reminders>()
  const [failed, setFailed] = useState(false)
  const [revision, refresh] = useState(0)
  const [reading, setReading] = useState<string>()
  const unread = data?.unread ?? 0

  useEffect(() => {
    let controller: AbortController | undefined
    function update() {
      if (document.hidden) return
      controller?.abort()
      const request = new AbortController()
      controller = request
      api
        .get<Reminders>('/admin/crm/reminders', request.signal)
        .then((result) => {
          if (!request.signal.aborted) {
            setData(result)
            setFailed(false)
          }
        })
        .catch(() => {
          if (!request.signal.aborted) setFailed(true)
        })
    }
    update()
    const timer = window.setInterval(update, 30000)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('tpc-crm-task-changed', update)
    return () => {
      controller?.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('tpc-crm-task-changed', update)
    }
  }, [api, revision])

  async function markRead(item: Reminder) {
    if (reading) return
    setReading(item.id)
    try {
      await api.post('/admin/crm/reminders/read', { id: item.id, revision: item.revision })
      refresh((n) => n + 1)
    } catch {
      setFailed(true)
    } finally {
      setReading(undefined)
    }
  }

  return (
    <>
      <button
        type="button"
        className="relative grid size-10 shrink-0 place-items-center rounded-lg text-[#ccc] hover:bg-tpc-elevated"
        aria-label={unread ? 'Lembretes de retorno · ' + unread + ' novos' : 'Lembretes de retorno'}
        aria-haspopup="dialog"
        onClick={() => {
          refresh((n) => n + 1)
          dialog.current?.showModal()
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        {unread > 0 && (
          <span className="absolute right-0 top-0 min-w-4 rounded-full bg-[#bf291f] px-1 text-[10px] font-semibold leading-4 text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="reminder-title"
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-[400px] border-l border-tpc-border bg-tpc-surface text-tpc-text backdrop:bg-black/70"
      >
        <div className="flex h-full flex-col">
          <header className="flex shrink-0 items-center justify-between border-b border-tpc-border p-4">
            <h2 id="reminder-title" className="font-semibold">
              Lembretes de retorno
            </h2>
            <button
              className={button}
              aria-label="Fechar lembretes"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="close" />
            </button>
          </header>
          <div className="crm-scroll flex-1 overflow-y-auto p-4">
            <p className="mb-3 text-xs text-[#bbb]">Seus retornos vencidos · {unread} não lidos</p>
            {failed && (
              <p role="alert" className="mb-3 text-sm text-[#ff998d]">
                Falha ao consultar lembretes.{' '}
                <button className="underline" onClick={() => refresh((n) => n + 1)}>
                  Tentar novamente
                </button>
              </p>
            )}
            {!data && !failed && (
              <p role="status" className="text-sm">
                Carregando…
              </p>
            )}
            {data?.items.length === 0 && (
              <p className="py-6 text-sm text-[#aaa]">
                Nenhum retorno atrasado sob sua responsabilidade.
              </p>
            )}
            <div className="grid gap-2">
              {data?.items.map((item) => (
                <article
                  key={item.id}
                  className="grid gap-2 rounded-xl border border-tpc-border bg-tpc-elevated p-3"
                >
                  <p className="text-xs text-[#ff9289]">
                    {item.reminderReadAt ? 'Atrasado' : 'Novo lembrete'} ·{' '}
                    {formatLeadDate(item.dueAt)}
                  </p>
                  <strong className="text-sm">{item.title}</strong>
                  <p className="text-xs text-[#bbb]">
                    {dealProtocol(item.deal.number)} · {item.deal.client}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      className="text-xs text-[#ff9289] hover:underline"
                      href={'/admin/crm?view=funil&deal=' + item.deal.id}
                      onClick={() => dialog.current?.close()}
                    >
                      Abrir oportunidade →
                    </a>
                    {!item.reminderReadAt && (
                      <button
                        type="button"
                        className="min-h-9 text-xs text-[#ccc] underline"
                        disabled={!!reading}
                        onClick={() => void markRead(item)}
                      >
                        Marcar como lido
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      </dialog>
    </>
  )
}
