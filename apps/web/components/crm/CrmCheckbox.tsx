import type { ComponentProps } from 'react'

type Props = Omit<ComponentProps<'input'>, 'type' | 'className' | 'children'> & {
  label: string
}

export function CrmCheckbox({ label, ...props }: Props) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-tpc-border bg-tpc-elevated px-3 py-2 text-[13px] leading-5 text-[#ddd] transition hover:border-tpc-border-strong has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60">
      <input {...props} type="checkbox" className="peer sr-only" />
      <span className="grid size-[18px] shrink-0 place-items-center self-center rounded-[5px] border border-[#777] bg-[#121212] text-white transition peer-checked:border-[#cf352a] peer-checked:bg-[#bf291f] peer-checked:[&>svg]:opacity-100 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white" aria-hidden="true">
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" className="opacity-0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 8 3 3 7-7" />
        </svg>
      </span>
      <span className="flex-1">{label}</span>
    </label>
  )
}
