'use client'

import { garageEmptyBanner } from '@/lib/copy/onboarding'

interface GarageEmptyBannerProps {
  onAddCar: () => void
}

export const GarageEmptyBanner = ({ onAddCar }: GarageEmptyBannerProps) => {
  return (
    <div className="mb-3 flex items-center gap-3.5 rounded-2xl border border-tpc-red/40 bg-tpc-red/[0.06] p-4 shadow-[0_0_24px_rgba(225,38,28,0.08)] md:p-5">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border border-tpc-red/40 bg-tpc-red/10 text-tpc-red">
        <svg
          width="26"
          height="26"
          viewBox="0 0 28 28"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          {/* Fastback GT silhouette */}
          <path d="M4.8 16.6H3.3a.9.9 0 0 1-.9-.9v-1.4c0-.5.3-.9.8-1l2.2-.5 3.6-2.8a3.2 3.2 0 0 1 2-.7h4.1c1 0 1.9.4 2.6 1l2.1 2 4.3.9c.9.2 1.5.9 1.5 1.8v.7a.9.9 0 0 1-.9.9h-1.4" />
          {/* Rocker panel */}
          <path d="M10.2 16.6h7.6" />
          {/* Side greenhouse window */}
          <path
            d="M9.6 12.6l2-1.7h3.3l2.2 1.7H9.6Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.2"
          />
          {/* LED headlight slash */}
          <path d="M22.9 14.3l1.9.3" />
          {/* Alloy wheels + center hubs */}
          <circle cx="7.5" cy="16.6" r="2.5" />
          <circle cx="7.5" cy="16.6" r="0.7" fill="currentColor" stroke="none" />
          <circle cx="20.5" cy="16.6" r="2.5" />
          <circle cx="20.5" cy="16.6" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-semibold tracking-tight text-tpc-text md:text-[15px]">
          {garageEmptyBanner.title}
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-tpc-text-secondary md:text-[12.5px]">
          {garageEmptyBanner.body}
        </p>
      </div>

      <button
        type="button"
        onClick={onAddCar}
        className="hidden flex-shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-tpc-red px-4 py-2 text-[12.5px] font-semibold text-tpc-text shadow-md shadow-tpc-red/30 transition hover:bg-tpc-red-dark sm:inline-flex"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        {garageEmptyBanner.cta}
      </button>

      <button
        type="button"
        onClick={onAddCar}
        aria-label={garageEmptyBanner.cta}
        className="flex h-10 w-10 flex-shrink-0 cursor-pointer items-center justify-center rounded-full bg-tpc-red text-tpc-text shadow-md shadow-tpc-red/30 transition hover:bg-tpc-red-dark sm:hidden"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </div>
  )
}
