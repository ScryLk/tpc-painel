'use client'

import { useEffect, useRef, useState } from 'react'
import { displayDate, formatMonthTitle, maskDate, monthCells, parseDate, shiftMonth, WEEKDAYS } from './calendar-model'
import { Icon } from './Icon'
import { CrmPopover } from './CrmPopover'
import { input, today } from './sales-model'

interface Props {
  name: string
  defaultValue: string
  ariaLabel: string
  min?: string
  required?: boolean
  onValueChange?: (day: string) => void
}

export function CrmDateInput({ name, defaultValue, ariaLabel, min, required, onValueChange }: Props) {
  const [text, setText] = useState(displayDate(defaultValue))
  const [open, setOpen] = useState(false)
  const [month, setMonth] = useState(defaultValue.slice(0, 7))
  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const day = parseDate(text)
  const currentDay = today()
  const invalid = !!text && (!day || (!!min && day < min))

  useEffect(() => {
    field.current?.setCustomValidity(invalid ? (day && min ? 'Escolha uma data a partir de ' + displayDate(min) + '.' : 'Informe uma data válida no formato DD/MM/AAAA.') : '')
  }, [day, invalid, min])

  useEffect(() => {
    if (!open) return
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open])

  function selectDate(value: string) {
    setText(displayDate(value))
    onValueChange?.(value)
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    <div ref={root} className="relative min-w-0" onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation()
        event.preventDefault()
        setOpen(false)
        trigger.current?.focus()
      }
    }}>
      <input type="hidden" name={name} value={day} />
      <div className={input + ' flex items-center gap-2 py-0 pr-1.5 focus-within:border-tpc-red'}>
        <input
          ref={field}
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          aria-invalid={invalid || undefined}
          placeholder="DD/MM/AAAA"
          value={text}
          required={required}
          onChange={(event) => {
            const next = maskDate(event.target.value)
            setText(next)
            onValueChange?.(parseDate(next))
          }}
          className="h-10 min-w-0 flex-1 bg-transparent font-mono text-base text-tpc-text placeholder:text-[#999] focus:outline-none sm:text-sm"
        />
        <button ref={trigger} type="button" aria-label={'Escolher ' + ariaLabel.toLowerCase()} aria-expanded={open} aria-haspopup="dialog" onClick={() => {
          if (!open) setMonth((day || min || currentDay).slice(0, 7))
          setOpen(!open)
        }} className={'grid size-8 shrink-0 cursor-pointer place-items-center rounded-md border transition ' + (open ? 'border-tpc-red/50 bg-tpc-red/15 text-[#ff8b83]' : 'border-transparent text-[#aaa] hover:bg-tpc-elevated hover:text-tpc-text')}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4m8-4v4" /></svg>
        </button>
      </div>
      {open && (
        <CrmPopover preferredWidth={340} anchor={root} onDismiss={() => setOpen(false)} role="dialog" aria-label={'Calendário · ' + ariaLabel} className="bg-[#141414] p-3">
          <div className="mb-3 flex items-center justify-between gap-1">
            <button type="button" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-tpc-border text-[#ccc] hover:bg-tpc-elevated"><span className="rotate-90"><Icon name="chevron" /></span></button>
            <strong aria-live="polite" className="text-center text-sm font-medium text-tpc-text">{formatMonthTitle(month)}</strong>
            <button type="button" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))} className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-tpc-border text-[#ccc] hover:bg-tpc-elevated"><span className="-rotate-90"><Icon name="chevron" /></span></button>
          </div>
          <div className="grid grid-cols-7 gap-y-1">
            {WEEKDAYS.map((weekday) => <span key={weekday} className="text-center font-mono text-xs uppercase text-[#aaa]">{weekday}</span>)}
            {monthCells(month).map((cell, index) => cell.day ? (
              <button key={cell.day} type="button" aria-label={displayDate(cell.day)} aria-pressed={cell.day === day} aria-current={cell.day === currentDay ? 'date' : undefined} disabled={!!min && cell.day < min} onClick={() => selectDate(cell.day!)} className={'grid aspect-square min-h-7 cursor-pointer place-items-center rounded-md text-xs transition disabled:cursor-not-allowed disabled:opacity-30 ' + (cell.day === day ? 'bg-[#bf291f] font-semibold text-white' : cell.day === currentDay ? 'border border-tpc-red/60 text-[#ff9289] hover:bg-tpc-elevated' : 'text-[#ddd] hover:bg-tpc-elevated')}>
                {cell.num}
              </button>
            ) : <span key={'empty-' + index} aria-hidden="true" />)}
          </div>
          <button type="button" disabled={!!min && currentDay < min} onClick={() => selectDate(currentDay)} className="mt-3 min-h-9 w-full cursor-pointer rounded-lg border border-tpc-border-strong bg-tpc-elevated text-xs font-medium text-tpc-text hover:bg-tpc-elevated-2 disabled:opacity-40">Hoje</button>
        </CrmPopover>
      )}
    </div>
  )
}
