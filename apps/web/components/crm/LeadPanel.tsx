'use client'

import { formatCrmPhone } from './phone'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useApi } from '@/lib/api/client'
import { formatLeadDate, type LeadListItem, type LeadDetail, stages } from './leads'
import { Icon } from './Icon'

export function LeadPanel({
  lead,
  close,
  convert,
}: {
  convert: () => void
  lead: LeadListItem
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const api = useApi()
  const [detail, setDetail] = useState<LeadDetail | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const path = '/admin/leads/' + encodeURIComponent(lead.id)
  const record = detail ?? lead

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api
      .get<{ lead: LeadDetail }>(path, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setDetail(res.lead)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [api, path, retry])

  return (
    <dialog
      ref={ref}
      aria-labelledby="lead-name"
      onClose={(e) => {
        if (!e.currentTarget.open) close()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) ref.current?.close()
      }}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-[460px] border-l border-tpc-border-strong bg-tpc-surface text-tpc-text backdrop:bg-black/65"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-tpc-border px-5 py-3 text-[13px] text-[#bbb]">
          Ficha do lead
          <button
            aria-label="Fechar ficha"
            className="grid size-10 place-items-center rounded-lg hover:bg-tpc-elevated-2"
            onClick={() => ref.current?.close()}
          >
            <Icon name="close" size={20} />
          </button>
        </header>
        <div className="tpc-scroll flex-1 overflow-y-auto p-6 text-sm [overflow-wrap:anywhere]">
          <h2 id="lead-name" className="text-2xl font-semibold tracking-tight">
            {record.name}
          </h2>
          <p className="mt-1 text-[13px] text-[#aaa]">
            Recebido em {formatLeadDate(record.createdAt)}
          </p>
          <dl className="my-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-4 border-y border-tpc-border py-5 [&>dt]:text-[#aaa]">
            <dt>Triagem</dt>
            <dd>{stages.find((s) => s.id === record.status)?.label}</dd>
            <dt>Veículo</dt>
            <dd>{[record.vehicle, record.year].filter(Boolean).join(' ') || 'Não informado'}</dd>
            <dt>Telefone</dt>
            <dd>{formatCrmPhone(record.phone) || 'Não informado'}</dd>
            <dt>E-mail</dt>
            <dd>{record.email}</dd>
            {detail?.source && (
              <>
                <dt>Origem</dt>
                <dd>{detail.source}</dd>
              </>
            )}
          </dl>
          <h3 className="font-semibold">Mensagem</h3>
          <p className="mt-2 whitespace-pre-wrap leading-relaxed text-[#ccc]">
            {(detail?.message ?? lead.messagePreview) || 'Sem mensagem'}
          </p>
          {failed ? (
            <div role="alert" className="mt-4 text-[#ff9b94]">
              Não foi possível abrir a ficha completa.
              <button
                className="block py-3 underline"
                onClick={() => {
                  setFailed(false)
                  setRetry((n) => n + 1)
                }}
              >
                Tentar novamente
              </button>
            </div>
          ) : (
            !detail && (
              <p role="status" className="mt-4 text-[#aaa]">
                Carregando ficha…
              </p>
            )
          )}
          {detail?.replyMessage && (
            <section className="mt-6 border-t border-tpc-border pt-5">
              <h3 className="font-semibold">Resposta registrada</h3>
              <p className="mt-1 text-xs text-[#aaa]">
                {detail.repliedBy?.name} {detail.repliedAt && formatLeadDate(detail.repliedAt)}
              </p>
              <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[#ccc]">
                {detail.replyMessage}
              </p>
            </section>
          )}
        </div>
        <footer className="grid gap-2 border-t border-tpc-border p-5">
          <button
            className="min-h-11 rounded-lg border border-tpc-border-strong bg-tpc-elevated text-sm font-medium hover:bg-tpc-elevated-2"
            onClick={convert}
          >
            Abrir no funil comercial
          </button>
          <Link
            href={path + '?from=crm'}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#c6271e] text-sm font-medium text-white hover:bg-[#d12a20]"
          >
            Abrir atendimento <Icon name="arrow" />
          </Link>
        </footer>
      </div>
    </dialog>
  )
}
