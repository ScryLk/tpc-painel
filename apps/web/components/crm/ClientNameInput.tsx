'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useApi } from '@/lib/api/client'
import { formatCrmPhone } from './phone'
import type { Match } from './plate-lookup'
import { input } from './sales-model'

export type Customer = Pick<Match, 'client' | 'email' | 'phone'> & { dealId: string | null }
type Suggestion = Customer & { hint: string | null }
type Results = { matches: Suggestion[]; truncated: boolean }
type Props = {
  value: string
  onChange: (name: string) => void
  onSelect: (customer: Customer) => void
}

export function ClientNameInput({ value, onChange, onSelect }: Props) {
  const id = useId()
  const api = useApi()
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [result, setResult] = useState<Results | 'error'>()
  const name = open ? value.trim() : ''
  const visible = name.length >= 2
  const items = result && result !== 'error' ? result.matches : []

  function toggle(show: boolean) {
    setOpen(show)
    setActive(-1)
    setResult(undefined)
  }

  function choose({ client, email, phone, dealId }: Suggestion) {
    toggle(false)
    onSelect({ client, email, phone, dealId })
  }

  useEffect(() => {
    if (name.length < 2) return
    const controller = new AbortController()
    const { signal } = controller
    const timeout = window.setTimeout(() => {
      controller.abort()
      setResult('error')
    }, 6000)
    const timer = window.setTimeout(async () => {
      try {
        const data = await api.post<Results>('/admin/crm/name-search', { name }, { signal })
        if (!signal.aborted) setResult(data)
      } catch {
        if (!signal.aborted) setResult('error')
      } finally {
        window.clearTimeout(timeout)
      }
    }, 250)
    return () => {
      controller.abort()
      window.clearTimeout(timeout)
      window.clearTimeout(timer)
    }
  }, [api, name])

  useEffect(() => {
    list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const message = !result
    ? 'Buscando clientes…'
    : result === 'error'
      ? 'Busca indisponível. Você pode preencher a ficha manualmente.'
      : !items.length
        ? 'Nenhum cliente encontrado. Continue com o nome digitado.'
        : result.truncated
          ? 'Mostrando 10 clientes. Digite mais para refinar a busca.'
          : items.length === 1
            ? 'Um cliente encontrado.'
            : items.length + ' clientes encontrados.'

  return (
    <div className="relative grid min-w-0 gap-1.5 text-[13px] text-[#ccc]">
      <label htmlFor={id}>Cliente</label>
      <input
        className={input}
        id={id}
        name="client"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={visible}
        aria-controls={visible ? id + '-list' : undefined}
        aria-activedescendant={items[active] ? id + '-' + active : undefined}
        autoComplete="off"
        placeholder="Digite o nome ou sobrenome"
        required
        minLength={2}
        maxLength={120}
        value={value}
        onBlur={() => toggle(false)}
        onChange={(event) => {
          const text = event.currentTarget.value
          if (!open || text.trim() !== name) toggle(true)
          onChange(text)
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Escape' && visible) {
            event.preventDefault()
            event.stopPropagation()
            toggle(false)
          } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (value.trim().length < 2) return
            event.preventDefault()
            if (!open) toggle(true)
            else if (items.length)
              setActive(
                event.key === 'ArrowDown'
                  ? (active + 1) % items.length
                  : active <= 0
                    ? items.length - 1
                    : active - 1,
              )
          } else if (event.key === 'Enter' && visible) {
            event.preventDefault()
            const item = items[active]
            if (item) choose(item)
            else toggle(false)
          }
        }}
      />
      {visible && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-tpc-border-strong bg-[#151515] shadow-2xl">
          <p
            role="status"
            className={
              items.length && result !== 'error' && !result?.truncated
                ? 'sr-only'
                : 'px-3 py-2.5 text-xs text-[#bbb]'
            }
          >
            {message}
          </p>
          <ul
            ref={list}
            id={id + '-list'}
            role="listbox"
            aria-label="Clientes encontrados"
            className="max-h-[min(16rem,40dvh)] overflow-y-auto overscroll-contain"
          >
            {items.map((item, index) => (
              <li
                key={index}
                id={id + '-' + index}
                role="option"
                aria-selected={index === active}
                className="grid min-h-12 cursor-pointer gap-1 border-b border-tpc-border px-3 py-2.5 last:border-0 hover:bg-tpc-elevated aria-selected:bg-[#342321] aria-selected:shadow-[inset_3px_0_#ff9289]"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(item)}
              >
                <span className="font-medium text-tpc-text">{item.client}</span>
                <span className="text-xs leading-5 text-[#bbb]">
                  {[formatCrmPhone(item.phone), item.email, item.hint].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
