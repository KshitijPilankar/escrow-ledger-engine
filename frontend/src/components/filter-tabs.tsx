import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { cn } from 'cn'
import { GLIDE } from '@/lib/motion'

/** Underlined tabs with optional counts. One row always: on phones it scrolls sideways. */
export function FilterTabs<K extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  id: string
  label: string
  tabs: readonly { key: K; label: string; count?: number }[]
  value: K
  onChange: (key: K) => void
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  // Keep the chosen tab in view without moving the page.
  useEffect(() => {
    const list = ref.current
    const tab = list?.querySelector<HTMLElement>('[aria-selected="true"]')
    if (!list || !tab) return
    const left = tab.offsetLeft
    if (left < list.scrollLeft) list.scrollLeft = left
    else if (left + tab.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollLeft = left + tab.offsetWidth - list.clientWidth
  }, [value])

  function onKeyDown(e: React.KeyboardEvent) {
    const now = tabs.findIndex((t) => t.key === value)
    const last = tabs.length - 1
    const next = { ArrowRight: now === last ? 0 : now + 1, ArrowLeft: now === 0 ? last : now - 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    onChange(tabs[next].key)
    ref.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <div ref={ref} role="tablist" aria-label={label} onKeyDown={onKeyDown} className={cn('no-scrollbar relative flex gap-1 overflow-x-auto overflow-y-hidden border-b', className)}>
      {tabs.map((t) => {
        const on = t.key === value
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${id}-tab-${t.key}`}
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.key)}
            className={cn(
              'relative h-10 shrink-0 px-3 text-sm whitespace-nowrap transition-colors outline-none focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
              on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-xs text-muted-foreground tabular">{t.count}</span>}
            {on && <motion.span layoutId={`${id}-underline`} transition={GLIDE} className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-foreground" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}
