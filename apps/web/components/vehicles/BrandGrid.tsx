'use client'

import { useState } from 'react'
import { cn } from '@tpc/ui'
import { BRANDS } from '@/lib/catalog/brands'

function BrandLogo({ src, alt, mono }: { src: string; alt: string; mono?: boolean }) {
  const [errored, setErrored] = useState(false)
  if (errored) {
    return (
      <span
        aria-hidden
        className="flex h-7 w-7 items-center justify-center rounded-full border border-tpc-border-strong font-mono text-[10px] font-bold uppercase tracking-wider text-tpc-text-tertiary"
      >
        {alt[0]}
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setErrored(true)}
      className={cn('h-8 w-auto max-w-[52px] object-contain', mono && 'brightness-0 invert')}
    />
  )
}

interface BrandGridProps {
  value?: string
  onChange: (brand: string) => void
  compact?: boolean
}

export function BrandGrid({ value, onChange, compact = false }: BrandGridProps) {
  return (
    <div
      className={cn(
        'grid gap-2',
        compact ? 'grid-cols-3 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6',
      )}
    >
      {BRANDS.map((b) => (
        <button
          key={b.slug}
          type="button"
          aria-pressed={value === b.name}
          aria-label={b.name}
          onClick={() => onChange(b.name)}
          className={cn(
            'flex min-w-0 cursor-pointer flex-col items-center justify-center rounded-xl border text-center transition',
            compact ? 'h-[70px] gap-1 px-0.5 [&>img]:h-6' : 'h-[96px] gap-2 p-2 md:h-[104px]',
            value === b.name
              ? 'border-tpc-red/60 bg-tpc-red/10 text-tpc-text'
              : 'border-tpc-border bg-tpc-surface text-tpc-text-secondary hover:border-tpc-red/60 hover:bg-tpc-red/[0.04] hover:text-tpc-text',
          )}
        >
          <BrandLogo src={b.logo} alt={b.name} mono={b.mono} />
          <span
            className={cn(
              'font-semibold tracking-tight',
              compact ? 'text-[11px] text-[#ccc] sm:text-xs' : 'text-[12px]',
            )}
          >
            {b.name}
          </span>
        </button>
      ))}
    </div>
  )
}
