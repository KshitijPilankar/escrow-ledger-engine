import { useId, type KeyboardEvent, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from 'cn'

const SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const

/**
 * Segmented tabs whose pill flows to the chosen one. Arrow keys, Home and End move the choice.
 * The look comes from the caller: `className` for the track, `tabClassName` and `pillClassName`.
 * Tab ids are `${id}-tab-${key}`; the panel is `${id}-panel`.
 */
export function LiquidTabs<K extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
  className,
  tabClassName,
  pillClassName,
}: {
  id: string
  label: string
  tabs: readonly { key: K; label: ReactNode }[]
  value: K
  onChange: (key: K) => void
  className?: string
  tabClassName?: (on: boolean) => string
  pillClassName?: string
}) {
  const pill = useId()

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const now = tabs.findIndex((t) => t.key === value)
    const last = tabs.length - 1
    const next = { ArrowRight: now === last ? 0 : now + 1, ArrowLeft: now === 0 ? last : now - 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    onChange(tabs[next].key)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    // `isolate` and no z-index on the buttons: the pill (z-0) stays behind every label (z-10) while it moves.
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('relative isolate grid gap-1 rounded-xl border p-1', className)}>
      {tabs.map((t) => {
        const on = t.key === value
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${id}-tab-${t.key}`}
            aria-selected={on}
            aria-controls={`${id}-panel`}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)}
            className={cn('relative flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/60 sm:min-h-10', tabClassName?.(on))}
          >
            {on && (
              <motion.span
                layoutId={pill}
                layoutDependency={value}
                transition={SPRING}
                className={cn('absolute inset-0 z-0', pillClassName)}
                style={{ borderRadius: 8 }}
                aria-hidden
              />
            )}
            <span className="relative z-10 flex items-center gap-2">{t.label}</span>
          </button>
        )
      })}
    </div>
  )
}
