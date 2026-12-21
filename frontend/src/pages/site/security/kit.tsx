import { useEffect, useRef, useState, type ComponentProps, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { useMotionValue, useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { useOnStage } from '@/lib/use-on-stage'
import { BUTTON } from '../how-it-works/kit'

// Shared pieces of the Security page. The column, sections and headings come from How it works.

export const PRIMARY = cn(BUTTON, 'bg-indigo-500 text-white hover:bg-indigo-600')
export const SECONDARY = cn(BUTTON, 'border border-white/[0.1] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]')
/** The small way back beside a primary button. */
export const QUIET = cn(BUTTON, 'px-3 text-zinc-400 hover:text-white disabled:pointer-events-none disabled:opacity-40')

/** An obsidian card with a hairline border and a light that follows the mouse. */
export function Card({ className, children, ...props }: ComponentProps<'div'>) {
  return (
    <div onPointerMove={trackPointer} {...props} className={cn('group/spot relative min-w-0 rounded-2xl border border-white/[0.08] bg-[#101015] p-5 sm:p-6', className)}>
      <Spotlight />
      {children}
    </div>
  )
}

const TONE = { emerald: 'text-emerald-400', indigo: 'text-indigo-300', amber: 'text-amber-400', zinc: 'text-zinc-400' } as const
export type Tone = keyof typeof TONE

/** A 6 px dot and a label on the bare surface. */
export function Status({ tone, className, children }: { tone: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-xs font-medium tabular-nums', TONE[tone], className)}>
      <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  )
}

/** One figure of a `dl`. */
export function Count({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-zinc-400">{label}</dt>
      <dd className="mt-1 text-xl leading-7 font-semibold tracking-tight text-white tabular-nums sm:text-2xl sm:leading-8">{children}</dd>
    </div>
  )
}

/**
 * Walks through `count` items, `hold` ms each. It waits while the visitor points at the host, has keyboard focus in
 * it, or cannot see it. Picking an item ends the walk, and with reduced motion it never starts.
 * Put `ref` and `bind` on the host. `progress` (0 to 1) is a motion value, so the line never renders React.
 */
export function useAutoStep(count: number, hold: number) {
  const ref = useRef<HTMLDivElement>(null)
  const elapsed = useRef(0)
  const progress = useMotionValue(0)
  const onStage = useOnStage(ref)
  const reduce = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const cycles = !picked && !reduce
  const running = cycles && onStage && !hovered && !focused

  useEffect(() => {
    if (!cycles) progress.set(1)
  }, [cycles, progress])

  // `elapsed` outlives the effect, so a pause resumes at the exact millisecond it stopped.
  useEffect(() => {
    if (!running) return
    let id = 0
    let last: number | null = null
    const tick = (now: number) => {
      elapsed.current += now - (last ?? now)
      last = now
      if (elapsed.current >= hold) {
        elapsed.current = 0
        setIndex((i) => (i + 1) % count)
      }
      progress.set(elapsed.current / hold)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [running, count, hold, progress])

  const pick = (next: number) => {
    setIndex(next)
    setPicked(true)
  }

  const bind = {
    // Mouse only: a tap also fires an enter, and no leave would ever follow it.
    onPointerEnter: (e: PointerEvent) => setHovered(e.pointerType === 'mouse'),
    onPointerLeave: () => setHovered(false),
    onFocus: (e: FocusEvent) => setFocused(e.target.matches(':focus-visible')),
    onBlur: () => setFocused(false),
  }

  return { ref, index, pick, progress, bind }
}

/** Several versions of one spot in one grid cell: the spot is always as tall as the tallest, so a change never moves the page. */
export function Stack({ index, className, children }: { index: number; className?: string; children: readonly ReactNode[] }) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)]', className)}>
      {children.map((child, i) => (
        // The old one goes at once and the new one fades in, so two never show through each other.
        <div key={i} inert={i !== index} className={cn('min-w-0 [grid-area:1/1]', i === index ? 'visible opacity-100 transition-opacity duration-300' : 'invisible opacity-0')}>
          {child}
        </div>
      ))}
    </div>
  )
}
