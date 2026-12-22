import type { CrmViewMode } from '@tpc/lib/business'
import { Icon } from './Icon'

const views = [
  { value: 'kanban', label: 'Quadro', icon: 'board' },
  { value: 'list', label: 'Lista', icon: 'list' },
] as const

export function ViewSwitch({ label, value, onChange }: {
  label: string
  value: CrmViewMode
  onChange: (mode: CrmViewMode) => void
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-lg bg-tpc-surface ring-1 ring-inset ring-tpc-border">
      {views.map(view => (
        <button
          key={view.value}
          type="button"
          title={view.label}
          aria-label={view.label}
          aria-pressed={value === view.value}
          onClick={() => onChange(view.value)}
          className="group grid size-11 place-items-center rounded-lg text-tpc-text-tertiary transition-colors duration-150 hover:text-tpc-text aria-pressed:text-tpc-accent"
        >
          <span className="grid h-9 w-9 place-items-center rounded-md transition-colors duration-150 group-hover:bg-tpc-elevated group-aria-pressed:bg-tpc-red/15 group-aria-pressed:ring-1 group-aria-pressed:ring-tpc-accent/30">
            <Icon name={view.icon} size={18} />
          </span>
        </button>
      ))}
    </div>
  )
}
