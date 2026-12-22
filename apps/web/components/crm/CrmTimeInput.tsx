'use client'

import { useEffect, useRef, useState } from 'react'

import { input } from './sales-model'
import { CrmPopover } from './CrmPopover'

const QUICK_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '13:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
] as const

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'))
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'))

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function formatTimeDraft(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4)
  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}

function clampCompleteTime(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.length < 3) return ''
  const padded = digits.length === 3 ? `0${digits}` : digits.slice(0, 4)
  const hh = Math.min(23, Number(padded.slice(0, 2)))
  const mm = Math.min(59, Number(padded.slice(2, 4)))
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

interface CrmTimeInputProps {
  name: string
  defaultValue?: string
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  required?: boolean
}

export function CrmTimeInput({
  name,
  defaultValue = '',
  value,
  onValueChange,
  placeholder = 'HH:MM',
  ariaLabel = 'Horário',
  required = false,
}: CrmTimeInputProps) {
  const [internal, setInternal] = useState(defaultValue)
  const text = value ?? internal
  function setText(next: string) {
    if (value === undefined) setInternal(next)
    onValueChange?.(next)
  }
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const validValue = TIME_RE.test(text) ? text : ''
  const [selHour, selMin] = validValue ? validValue.split(':') : ['', '']

  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  const pickHour = (h: string) => {
    setText(`${h}:${selMin || '00'}`)
  }

  const pickMinute = (m: string) => {
    setText(`${selHour || '09'}:${m}`)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div
      ref={rootRef}
      className="relative min-w-0"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          e.preventDefault()
          setOpen(false)
          triggerRef.current?.focus()
        }
      }}
    >
      <input type="hidden" name={name} value={validValue} />

      <div
        className={
          input +
          ' flex items-center gap-2 py-0 pr-1.5 focus-within:border-tpc-red'
        }
      >
        <input
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          placeholder={placeholder}
          value={text}
          maxLength={5}
          required={required}
          pattern="([01][0-9]|2[0-3]):[0-5][0-9]"
          title="Informe um horário válido no formato HH:MM"
          onChange={(e) => setText(formatTimeDraft(e.target.value))}
          onBlur={() => {
            if (!text.trim()) {
              setText('')
            } else if (!TIME_RE.test(text)) {
              setText(clampCompleteTime(text))
            }
          }}
          className="h-10 min-w-0 flex-1 bg-transparent font-mono text-base sm:text-sm tracking-[0.06em] text-tpc-text placeholder:text-[#777] focus:outline-none"
        />

        {text && (
          <button
            type="button"
            aria-label="Limpar horário"
            onClick={() => setText('')}
            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-xs text-[#999] transition hover:bg-tpc-elevated hover:text-tpc-text"
          >
            ✕
          </button>
        )}

        <button
          type="button"
          ref={triggerRef}
          aria-label="Escolher horário"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={
            'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border transition ' +
            (open
              ? 'border-tpc-red/50 bg-tpc-red/15 text-[#ff8b83]'
              : 'border-transparent text-[#aaa] hover:bg-tpc-elevated hover:text-tpc-text')
          }
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
        </button>
      </div>

      {open && (
        <CrmPopover anchor={rootRef} align="right" onDismiss={() => setOpen(false)} role="dialog" aria-label="Selecionar horário" className="bg-[#141414] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#999]">
              Horários rápidos
            </span>
            {validValue && (
              <span className="font-mono text-xs font-semibold text-[#ff8b83]">
                {validValue}
              </span>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {QUICK_SLOTS.map((slot) => {
              const active = slot === validValue
              return (
                <button
                  key={slot}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setText(slot)
                    setOpen(false)
                    triggerRef.current?.focus()
                  }}
                  className={
                    'cursor-pointer rounded-lg border py-1.5 font-mono text-xs transition ' +
                    (active
                      ? 'border-tpc-red bg-tpc-red/20 font-semibold text-tpc-text'
                      : 'border-tpc-border bg-tpc-surface text-[#ccc] hover:border-tpc-border-strong hover:bg-tpc-elevated')
                  }
                >
                  {slot}
                </button>
              )
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-tpc-border pt-3">
            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#888]">
                Hora
              </div>
              <div className="grid max-h-28 grid-cols-4 gap-1 overflow-y-auto pr-1">
                {HOURS.map((h) => {
                  const active = h === selHour
                  return (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={active}
                      onClick={() => pickHour(h)}
                      className={
                        'cursor-pointer rounded py-1 font-mono text-[11px] transition ' +
                        (active
                          ? 'bg-tpc-red font-semibold text-white'
                          : 'bg-tpc-surface text-[#bbb] hover:bg-tpc-elevated hover:text-tpc-text')
                      }
                    >
                      {h}
                    </button>
                  )
                })}
              </div>
            </div>

            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#888]">
                Minuto
              </div>
              <div className="grid max-h-28 grid-cols-3 gap-1 overflow-y-auto pr-1">
                {MINUTES.map((m) => {
                  const active = m === selMin
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() => pickMinute(m)}
                      className={
                        'cursor-pointer rounded py-1 font-mono text-[11px] transition ' +
                        (active
                          ? 'bg-tpc-red font-semibold text-white'
                          : 'bg-tpc-surface text-[#bbb] hover:bg-tpc-elevated hover:text-tpc-text')
                      }
                    >
                      {m}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </CrmPopover>
      )}
    </div>
  )
}
