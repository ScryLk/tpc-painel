'use client'

import { useEffect, useRef, useState } from 'react'

import { Icon, type IconName } from './Icon'
import { CrmPopover } from './CrmPopover'
import { input } from './sales-model'

const buttonTrigger =
  'inline-flex min-h-11 items-center justify-between gap-2 rounded-lg border border-tpc-border-strong bg-tpc-elevated px-3 text-[13px] font-medium text-[#ddd] hover:bg-tpc-elevated-2 disabled:opacity-50'

export interface CrmSelectOption {
  value: string
  label: string
  group?: string
  icon?: IconName
}

interface CrmSelectProps {
  options: CrmSelectOption[]
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  name?: string
  required?: boolean
  placeholder?: string
  ariaLabel?: string
  variant?: 'button' | 'input'
  align?: 'left' | 'right'
  className?: string
  menuClassName?: string
  prefix?: string
  compactIcon?: IconName
  compactLabel?: string
  highlighted?: boolean
  disabled?: boolean
  action?: { label: string; onClick: () => void }
}

const optionRow =
  'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px] transition hover:bg-tpc-elevated'

const menuRow =
  'group flex w-full min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-1.5 text-left text-[13px] leading-5 text-tpc-text transition-colors hover:bg-white/[0.07] focus-visible:bg-white/[0.07] focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-[#ff9289] aria-selected:font-medium aria-selected:text-[#ff9289] pointer-coarse:min-h-11'

const menuDivider = 'mx-2 my-1.5 h-px bg-white/[0.12]'

export function CrmSelect({
  options,
  value,
  defaultValue = '',
  onChange,
  name,
  required = false,
  placeholder = 'Selecione',
  ariaLabel,
  variant = 'input',
  align = 'left',
  className = '',
  menuClassName = '',
  prefix,
  compactIcon,
  compactLabel,
  highlighted = false,
  disabled = false,
  action,
}: CrmSelectProps) {
  const isControlled = value !== undefined
  const [internal, setInternal] = useState(defaultValue)
  const current = isControlled ? value : internal

  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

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

  const selectedOption = options.find((o) => o.value === current)
  const groups = new Map<string | undefined, CrmSelectOption[]>()
  for (const option of options) {
    const group = groups.get(option.group) ?? []
    group.push(option)
    groups.set(option.group, group)
  }
  const toolbar = variant === 'button'
  const triggerBase = toolbar
    ? buttonTrigger
    : input + ' flex w-full items-center justify-between gap-2.5 text-left'

  const selectValue = (next: string) => {
    if (!isControlled) setInternal(next)
    onChange?.(next)
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div
      ref={rootRef}
      className={'relative min-w-0 ' + className}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation()
          e.preventDefault()
          setOpen(false)
          triggerRef.current?.focus()
          return
        }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
        if (!open) {
          if (e.key === 'Home' || e.key === 'End' || disabled) return
          e.preventDefault()
          setOpen(true)
          const last = e.key === 'ArrowUp'
          requestAnimationFrame(() => {
            const rows = rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]')
            const selected = rootRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]')
            const target = selected ?? (last ? rows?.[rows.length - 1] : rows?.[0])
            target?.focus()
          })
          return
        }
        const rows = Array.from(rootRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ?? [])
        if (!rows.length) return
        e.preventDefault()
        const index = rows.indexOf(document.activeElement as HTMLButtonElement)
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1
          : e.key === 'ArrowDown' ? Math.min(index + 1, rows.length - 1) : Math.max(index - 1, 0)
        rows[next]?.focus()
      }}
    >
      {name && (
        <input
          type="text"
          name={name}
          value={current}
          required={required}
          tabIndex={-1}
          aria-hidden="true"
          onChange={() => {}}
          className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0"
        />
      )}
      <button
        type="button"
        ref={triggerRef}
        aria-label={ariaLabel}
        title={toolbar ? (highlighted ? selectedOption?.label : ariaLabel) : undefined}
        aria-description={selectedOption?.label}
        data-highlighted={highlighted || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={(event) => {
          // WebKit pode deixar o foco fora do seletor após um clique.
          if (toolbar) event.currentTarget.focus({ preventScroll: true })
          setOpen((v) => !v)
        }}
        className={triggerBase + ' max-w-full cursor-pointer disabled:cursor-not-allowed' + (highlighted ? ' border-[#a33931] bg-[#25110f]' : '')}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {compactIcon && <span className="crm-compact-icon hidden"><Icon name={compactIcon} /></span>}
          {compactLabel && <span className="crm-compact-label hidden">{compactLabel}</span>}
          {prefix && <span className="shrink-0 font-normal text-[#aaa]">{prefix}</span>}
          <span className={'truncate ' + (highlighted ? 'text-[#ff9289]' : selectedOption ? 'text-tpc-text' : 'text-[#999]')}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <span
          className={
            'inline-flex shrink-0 text-[#aaa] transition-transform duration-150 ' +
            (open ? 'rotate-180' : '')
          }
        >
          <Icon name="chevron" size={13} />
        </span>
      </button>

      {open && (
        <CrmPopover
          anchor={rootRef}
          align={align}
          preferredWidth={toolbar ? 280 : 240}
          matchAnchorWidth
          heightLimit={groups.size > 1 ? 440 : 256}
          onDismiss={() => setOpen(false)}
          className={(toolbar
            ? 'bg-tpc-elevated-2 p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.65)] '
            : 'bg-[#161616] p-1 ') + menuClassName}
        >
          <div role="listbox" aria-label={ariaLabel}>
            {Array.from(groups, ([group, rows], index) => (
              <div key={group ?? ''} role={group ? 'group' : 'presentation'} aria-label={group}>
                {index > 0 && <div aria-hidden className={menuDivider} />}
                {rows.map((opt) => {
                  const isSelected = opt.value === current
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => selectValue(opt.value)}
                      className={toolbar ? menuRow : optionRow + ' ' + (isSelected ? 'bg-tpc-elevated font-medium text-tpc-text' : 'text-[#ccc]')}
                    >
                      {opt.icon && (
                        <span className={isSelected ? 'text-[#ff766b]' : 'text-[#b5b5b5] group-hover:text-tpc-text'}>
                          <Icon name={opt.icon} size={17} />
                        </span>
                      )}
                      <span className={toolbar ? 'min-w-0 flex-1 [overflow-wrap:anywhere]' : 'truncate'}>{opt.label}</span>
                      {isSelected && (toolbar
                        ? <Icon name="tick" size={17} />
                        : <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-tpc-red" aria-hidden />
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          {action && (
            <div className="sticky bottom-0 flow-root bg-tpc-elevated-2">
              <div aria-hidden className={menuDivider} />
              <button
                type="button"
                className={menuRow}
                onClick={() => {
                  setOpen(false)
                  triggerRef.current?.focus()
                  action.onClick()
                }}
              >
                <span className="text-[#ff766b]"><Icon name="plus" size={17} /></span>
                {action.label}
              </button>
            </div>
          )}
        </CrmPopover>
      )}
    </div>
  )
}
