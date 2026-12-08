'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

import { cn } from '@tpc/ui'

export interface TpcDropdownOption {
  value: string
  label: string
  accent?: boolean
}

interface TpcDropdownProps {
  ariaLabel: string
  placeholder: string
  value: string
  options: TpcDropdownOption[]
  onChange: (value: string) => void
  searchable?: boolean
  searchPlaceholder?: string
  numeric?: boolean
}

export const TpcDropdown = ({
  ariaLabel,
  placeholder,
  value,
  options,
  onChange,
  searchable = false,
  searchPlaceholder = 'Filtrar…',
  numeric = false,
}: TpcDropdownProps) => {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(-1)
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const selectedOption = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.accent || o.label.toLowerCase().includes(q))
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onMouseDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIdx(-1)
      if (searchable) {
        requestAnimationFrame(() => searchRef.current?.focus())
      }
    }
  }, [open, searchable])

  const select = (val: string) => {
    onChange(val)
    setOpen(false)
  }

  const handleKeyNav = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIdx((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && activeIdx >= 0 && filtered[activeIdx]) {
      e.preventDefault()
      select(filtered[activeIdx].value)
    }
  }

  return (
    <div ref={rootRef} className="relative" onKeyDown={handleKeyNav}>
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border bg-[#060606] px-4 py-3.5 text-left transition outline-none',
          numeric && 'tpc-num text-lg',
          !numeric && 'text-base',
          open
            ? 'border-tpc-red shadow-[0_0_20px_rgba(225,38,28,0.2)] ring-1 ring-tpc-red/40'
            : 'border-tpc-red/40 hover:border-tpc-red/75',
        )}
      >
        <span
          className={cn(
            'truncate',
            selectedOption ? 'font-medium text-tpc-text' : 'text-tpc-text-tertiary',
          )}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          className={cn(
            'shrink-0 text-tpc-red transition-transform duration-150',
            open && 'rotate-180',
          )}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="mt-2 overflow-hidden rounded-xl border border-tpc-red/50 bg-[#050505] shadow-[0_18px_48px_rgba(0,0,0,0.9),0_0_24px_rgba(225,38,28,0.14)]"
        >
          {searchable && (
            <div className="flex items-center gap-2 border-b border-tpc-red/25 bg-black px-3.5 py-2.5">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 text-tpc-red/80"
                aria-hidden
              >
                <circle cx="11" cy="11" r="8" />
                <path d="M21 21l-4.3-4.3" />
              </svg>
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setActiveIdx(0)
                }}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full bg-transparent text-sm text-tpc-text placeholder:text-tpc-text-tertiary focus:outline-none"
              />
            </div>
          )}

          <div className="tpc-scroll max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-4 py-3 text-xs text-tpc-text-tertiary">
                Nenhum resultado encontrado.
              </div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value
                const isHighlighted = idx === activeIdx
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => select(opt.value)}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition',
                      numeric && !opt.accent && 'tpc-num text-[15px]',
                      opt.accent &&
                        'mt-1 border-t border-tpc-red/20 font-medium text-tpc-red hover:bg-tpc-red/12',
                      !opt.accent &&
                        isSelected &&
                        'bg-tpc-red/15 font-semibold text-tpc-text',
                      !opt.accent &&
                        !isSelected &&
                        (isHighlighted
                          ? 'bg-tpc-red/[0.08] text-tpc-text'
                          : 'text-tpc-text-secondary hover:bg-tpc-red/[0.08] hover:text-tpc-text'),
                    )}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && !opt.accent && (
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="shrink-0 text-tpc-red"
                        aria-hidden
                      >
                        <path d="M5 12l5 5L20 7" />
                      </svg>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
