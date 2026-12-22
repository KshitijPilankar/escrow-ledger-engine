/*
 * ContractArcGauge: one contract's value as a segmented 200° arc, with the total set inside the arch and
 * a plain breakdown underneath. The whole arc is 100 % of the contract; each rounded segment is one state.
 *
 * Arc and breakdown share one highlight: pointing at (or tabbing to) either side thickens that segment,
 * softens the rest and swaps the readout to that slice. The readout is laid over the arch, so nothing moves.
 * A mouse click or Enter on a slice calls `onSelect`; a tap only toggles the highlight.
 *
 * Reusable: needs nothing but slices and a caption. `split` puts arc and breakdown side by side from md up;
 * with a `footer` (a quiet line under the breakdown) the split is 5:7 and follows the nearest `@container`.
 */
import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'
import { formatInrShort } from '@/lib/api'
import type { MilestoneState } from './model'
import { Rupees } from './parts'

export interface ArcSlice {
  state: MilestoneState
  paise: number
}

/** Text colour carries both the SVG stroke and the legend dot (currentColor). */
const TONE: Record<MilestoneState, { label: string; color: string }> = {
  released: { label: 'Released', color: 'text-[#10B981]' },
  locked: { label: 'In escrow', color: 'text-[#6366F1]' },
  disputed: { label: 'Disputed', color: 'text-[#F59E0B]' },
  pending: { label: 'Awaiting funds', color: 'text-[#CBD5E1] dark:text-[#3F3F46]' },
  refunded: { label: 'Refunded', color: 'text-[#F43F5E]' },
}

/* ---------------------------------------------------------------- geometry (px, 1:1 with the viewBox) */

const W = 188
const H = 118
const R = 84
const CX = W / 2
const CY = 92
const STROKE = 10
const STROKE_ON = 13
const SWEEP = 200
const LENGTH = (R * SWEEP * Math.PI) / 180
/** Clear space between two rounded ends. */
const GAP = 5
/** Shortest drawn segment: still reads as a rounded bar, not a dot. */
const MIN = 15

/** Point at `d` px along the arc, starting from its left foot. */
function at(d: number) {
  const a = ((180 - (SWEEP - 180) / 2) * Math.PI) / 180 + d / R
  return `${(CX + R * Math.cos(a)).toFixed(2)} ${(CY + R * Math.sin(a)).toFixed(2)}`
}

const arc = (from: number, to: number) => `M ${at(from)} A ${R} ${R} 0 ${(to - from) / R > Math.PI ? 1 : 0} 1 ${at(to)}`

/** Start and end of every segment, rounded ends included. Slivers get MIN; the others share what is left. */
function layout(values: number[]) {
  const room = LENGTH - GAP * (values.length - 1)
  const small = new Set<number>()
  let share = (_v: number) => 0
  for (;;) {
    const rest = values.reduce((t, v, i) => (small.has(i) ? t : t + v), 0)
    const free = room - small.size * MIN
    share = (v) => (v / rest) * free
    const next = values.findIndex((v, i) => !small.has(i) && share(v) < MIN)
    if (next < 0) break
    small.add(next)
  }
  let from = 0
  return values.map((v, i) => {
    const seg = { from, to: from + (small.has(i) ? MIN : share(v)) }
    from = seg.to + GAP
    return seg
  })
}

/** Whole percentages that always add up to 100 (largest remainder). */
function percentages(values: number[]) {
  const total = values.reduce((t, v) => t + v, 0)
  const exact = values.map((v) => (v / total) * 100)
  const out = exact.map(Math.floor)
  const order = exact.map((_, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]))
  const left = 100 - out.reduce((t, v) => t + v, 0)
  for (const i of order.slice(0, left)) out[i]++
  return out.map((p) => (p === 0 ? '<1%' : `${p}%`))
}

/* ---------------------------------------------------------------- component */

export function ContractArcGauge({
  slices: all,
  caption,
  onSelect,
  split = false,
  footer,
  className,
}: {
  slices: ArcSlice[]
  /** Quiet line under the total: "1 of 4 released". */
  caption: string
  onSelect?: () => void
  split?: boolean
  footer?: React.ReactNode
  className?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const pressed = useRef<string | null>(null)
  const [active, setActive] = useState<MilestoneState | null>(null)

  const slices = all.filter((s) => s.paise > 0)
  const values = slices.map((s) => s.paise)
  const total = values.reduce((t, v) => t + v, 0)
  const segments = layout(values)
  const percent = percentages(values)
  const on = slices.findIndex((s) => s.state === active)

  // A tapped highlight has no pointer-leave: the next press outside clears it.
  useEffect(() => {
    if (!active) return
    const clear = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setActive(null)
    }
    document.addEventListener('pointerdown', clear)
    return () => document.removeEventListener('pointerdown', clear)
  }, [active])

  const bind = (state: MilestoneState) => ({
    onPointerEnter: (e: React.PointerEvent) => e.pointerType !== 'touch' && setActive(state),
    onPointerLeave: (e: React.PointerEvent) => e.pointerType !== 'touch' && setActive(null),
    onPointerDown: (e: React.PointerEvent) => {
      pressed.current = e.pointerType
    },
    onClick: () => {
      const touch = pressed.current === 'touch'
      pressed.current = null
      if (touch) setActive((s) => (s === state ? null : state))
      else onSelect?.()
    },
  })

  const amount = formatInrShort(on < 0 ? total : slices[on].paise)

  return (
    <div ref={root} className={cn(split && (footer ? '@lg:grid @lg:grid-cols-12 @lg:items-center @lg:gap-x-5' : 'md:grid md:grid-cols-2 md:items-center md:gap-x-10'), className)}>
      <div className={cn('relative mx-auto', footer && '@lg:col-span-5')} style={{ width: W, height: H }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" className="block" aria-hidden>
          {slices.length === 0 && <path d={arc(STROKE / 2, LENGTH - STROKE / 2)} stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round" className={TONE.pending.color} />}
          {slices.map((s, i) => (
            <path
              key={s.state}
              data-arc={s.state}
              d={arc(segments[i].from + STROKE / 2, segments[i].to - STROKE / 2)}
              stroke="currentColor"
              strokeLinecap="round"
              className={cn(TONE[s.state].color, 'transition-[stroke-width,opacity] duration-150 ease-out motion-reduce:transition-none')}
              style={{ strokeWidth: i === on ? STROKE_ON : STROKE, opacity: on >= 0 && i !== on ? 0.35 : 1 }}
            />
          ))}
          {/* Wider invisible targets that meet mid-gap, so moving along the arc never flickers back to the total. */}
          {slices.map((s, i) => (
            <path
              key={s.state}
              data-arc-hit={s.state}
              d={arc(segments[i].from - (i ? GAP / 2 : 0), segments[i].to + (i < slices.length - 1 ? GAP / 2 : 0))}
              stroke="transparent"
              strokeWidth={24}
              className={cn('pointer-events-auto', onSelect && 'cursor-pointer')}
              {...bind(s.state)}
            />
          ))}
        </svg>
        <div key={active ?? 'total'} data-arc-readout className="pointer-events-none absolute inset-x-0 bottom-3 animate-in text-center transition-none duration-150 ease-out fade-in-40 motion-reduce:animate-none">
          <Rupees text={amount} className={cn('block font-medium tracking-tight', amount.length > 10 ? 'text-[19px] leading-8' : 'text-[26px] leading-8')} />
          <span className="block text-xs leading-4 text-muted-foreground tabular">{on < 0 ? caption : `${TONE[slices[on].state].label} · ${percent[on]}`}</span>
        </div>
      </div>

      {slices.length > 0 && (
        <div className={cn('mt-4', split && (footer ? '@lg:col-span-7 @lg:mt-0' : 'md:mt-0'))}>
          <ul>
            {slices.map((s, i) => (
              <li key={s.state}>
                <button
                  type="button"
                  data-arc-row={s.state}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(s.state)}
                  onBlur={() => setActive(null)}
                  {...bind(s.state)}
                  className={cn(
                    'pointer-events-auto -mx-2 flex w-[calc(100%+1rem)] items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] leading-5 transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                    i === on && 'bg-slate-900/[0.04] dark:bg-white/[0.05]',
                  )}
                >
                  <span className={cn('size-2 shrink-0 rounded-full bg-current', TONE[s.state].color)} aria-hidden />
                  <span className="min-w-0 flex-1">{TONE[s.state].label}</span>
                  <span className="font-medium tabular">{formatInrShort(s.paise)}</span>
                  <span className="w-9 shrink-0 text-right text-muted-foreground tabular">{percent[i]}</span>
                </button>
              </li>
            ))}
          </ul>
          {footer}
        </div>
      )}
    </div>
  )
}
