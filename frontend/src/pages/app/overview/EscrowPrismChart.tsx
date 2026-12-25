/*
 * EscrowPrismChart: escrow money as 3D extruded, hatched prisms (after the Hectra payments breakdown).
 * Reusable: the Overview passes every live milestone and ledger movement; a contract page passes one
 * contract's milestones and movements with scope="contract" and gets the same chart.
 *
 * Three modes, one fixed height so switching never shifts the page:
 *  - 7D: one prism per calendar day. 30D: six 5-day periods ending today, so the prisms keep the same wide
 *    proportions. Height = money held in escrow when the day or period closes; the callout adds what was
 *    locked and released in it. Nothing held is a thin floor plate. Clicking a 30D period opens its five days
 *    in place, with a way back above the plot.
 *  - Overall: lifetime buckets (Contracted, Total funded, In escrow, Released, plus Disputed / Refunded
 *    only when above ₹0), each with its milestone count and share of the contracted total.
 *
 * Each prism is an oblique projection: a hatched front face, a lit top bevel and a shaded right side.
 * At rest nothing is highlighted. The hovered or keyboard-focused column (arrow keys move it, Escape clears
 * it) gets a full-height spotlight, a 2 px baseline tick and a Newsreader callout just above its own prism.
 * On touch a tap opens the callout; tapping the same column or anywhere else closes it.
 */
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft } from 'lucide-react'
import { cn } from 'cn'
import { formatInrAxis, formatInrShort, type EscrowTxType, type LedgerViewRow, type MilestoneDto, type UserRole } from '@/lib/api'
import { EASE_OUT } from '@/lib/motion'
import { plural } from './model'
import { Rupees, Segmented } from './parts'

/* ================================================================ public props */

export type PrismMode = '7D' | '30D' | 'OVERALL'

/** The fields the chart reads; full MilestoneResponse / LedgerViewRow objects fit as they are. */
export type PrismMilestone = Pick<MilestoneDto, 'status' | 'amountPaise' | 'contractId'>
export type PrismTransaction = Pick<LedgerViewRow, 'amountPaise' | 'createdAt'> & { type: EscrowTxType }

export interface EscrowPrismChartProps {
  /** "overall" counts across contracts (Overview); "contract" is one contract (contract page). */
  scope?: 'overall' | 'contract'
  /** Cancelled milestones are ignored. */
  milestones: PrismMilestone[]
  transactions: PrismTransaction[]
  /** Freelancers read "Secured for you" and "Earned". */
  role?: UserRole
  title?: string
  /** The surrounding card already names the chart: keep `title` for screen readers only. */
  hideTitle?: boolean
  subtitle?: string
  /** id for the title, so the surrounding section can be labelled by it. */
  headingId?: string
  /**
   * Where the range toggle and "Back to 30D" go when the surrounding card owns the header row. Leave out to
   * keep them inside the chart; null draws them nowhere (the chart is hidden).
   */
  controlsSlot?: HTMLElement | null
  defaultMode?: PrismMode
  className?: string
}

/* ================================================================ data */

interface Column {
  key: string
  /** Under the prism (date or bucket name). */
  axis: string
  paise: number
  /** Callout: small label above the figure. */
  caption: string
  rows: { label: string; value: string }[]
  note?: { text: string; tone: 'dispute' | 'muted' }
  /** Screen-reader summary for the column. */
  aria: string
}

const dayLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const startOfDay = (t: number) => {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Date windows: a week of single days, or 30 days as six 5-day periods, so the prisms stay equally wide. */
const WINDOWS = { '7D': { count: 7, days: 1 }, '30D': { count: 6, days: 5 } } as const
type DateMode = keyof typeof WINDOWS

/** First local midnight of the window that ends today. Steps by calendar day, not by 24 h. */
function windowStart(mode: DateMode, now = Date.now()): Date {
  const start = new Date(startOfDay(now))
  start.setDate(start.getDate() - (WINDOWS[mode].count * WINDOWS[mode].days - 1))
  return start
}

/** "18–22 Dec", or "28 Nov–2 Dec" across months (day and month kept together when a label wraps). */
function rangeLabel(from: Date, to: Date): string {
  if (from.getTime() === to.getTime()) return dayLabel.format(to)
  if (from.getMonth() === to.getMonth()) return `${from.getDate()}–${dayLabel.format(to)}`
  return [from, to].map((d) => dayLabel.format(d).replace(' ', '\u00a0')).join('–')
}

/** `count` consecutive periods of `days` calendar days from `start`; the default is the mode's own window. */
interface Span {
  start: Date
  count: number
  days: number
}
const spanOf = (mode: DateMode): Span => ({ start: windowStart(mode), ...WINDOWS[mode] })
/** The five single days of one 30D period. */
const daysOf = (periodStart: number): Span => ({ start: new Date(periodStart), count: WINDOWS['30D'].days, days: 1 })
/** Local midnight that closes the span. */
function spanEnd({ start, count, days }: Span): Date {
  const d = new Date(start)
  d.setDate(d.getDate() + count * days)
  return d
}

/** One column per day or period; height is the escrow balance when it closes. `txs` is oldest first. */
function dateColumns(txs: PrismTransaction[], { start, count, days }: Span, freelancer: boolean): Column[] {
  const when = days === 1 ? 'on this day' : 'in period'
  const midnight = (offset: number) => {
    const d = new Date(start)
    d.setDate(d.getDate() + offset)
    return d
  }
  let held = 0
  let next = 0
  const take = (before: number) => {
    const sum = { FUND: 0, RELEASE: 0, REFUND: 0 }
    for (; next < txs.length && new Date(txs[next].createdAt).getTime() < before; next++) sum[txs[next].type] += txs[next].amountPaise
    held += sum.FUND - sum.RELEASE - sum.REFUND
    return sum
  }
  take(start.getTime()) // the balance carried into the window

  return Array.from({ length: count }, (_, i) => {
    const from = midnight(i * days)
    const moved = take(midnight((i + 1) * days).getTime())
    const label = rangeLabel(from, midnight((i + 1) * days - 1))
    const rows = [
      { label: `Locked ${when}`, value: formatInrShort(moved.FUND) },
      { label: `${freelancer ? 'Paid out' : 'Released'} ${when}`, value: formatInrShort(moved.RELEASE) },
    ]
    if (moved.REFUND > 0) rows.push({ label: `Refunded ${when}`, value: formatInrShort(moved.REFUND) })
    return {
      key: String(from.getTime()),
      axis: label,
      paise: Math.max(0, held),
      caption: `${label} · ${freelancer ? 'Secured for you' : 'Held in escrow'}`,
      rows,
      aria: `${label}: ${formatInrShort(held)} held in escrow, ${rows.map((r) => `${r.value} ${r.label.toLowerCase()}`).join(', ')}`,
    }
  })
}

const FUNDED_EVER: MilestoneStatus[] = ['FUNDED', 'SUBMITTED', 'DISPUTED', 'RELEASED', 'REFUNDED']
const HELD: MilestoneStatus[] = ['FUNDED', 'SUBMITTED', 'DISPUTED']
type MilestoneStatus = MilestoneDto['status']

/** Lifetime buckets. Total funded = In escrow + Released + Refunded; Disputed is part of In escrow. */
function lifetimeColumns(ms: PrismMilestone[], scope: 'overall' | 'contract', freelancer: boolean): Column[] {
  const sum = (l: PrismMilestone[]) => l.reduce((s, m) => s + m.amountPaise, 0)
  const total = sum(ms)
  const pct = (p: number) => `${total ? Math.round((p / total) * 100) : 0}%`
  const bucket = (key: string, label: string, list: PrismMilestone[], extra: Partial<Column> = {}): Column => {
    const paise = sum(list)
    const rows = [
      { label: 'Milestones', value: String(list.length) },
      { label: key === 'contracted' ? 'Share' : 'Of contracted', value: pct(paise) },
    ]
    return { key, axis: label, paise, caption: label, rows, aria: `${label}: ${formatInrShort(paise)}, ${plural(list.length, 'milestone')}, ${pct(paise)} of contracted`, ...extra }
  }
  const funded = ms.filter((m) => FUNDED_EVER.includes(m.status))
  const held = ms.filter((m) => HELD.includes(m.status))
  const disputed = ms.filter((m) => m.status === 'DISPUTED')
  const refunded = ms.filter((m) => m.status === 'REFUNDED')
  const contracts = new Set(ms.map((m) => m.contractId)).size

  const contracted = bucket('contracted', 'Contracted', ms)
  if (scope === 'overall') contracted.rows = [{ label: 'Contracts', value: String(contracts) }, contracted.rows[0]]
  const cols = [
    contracted,
    bucket('funded', 'Total funded', funded, refunded.length ? { note: { text: `incl. ${formatInrShort(sum(refunded))} refunded`, tone: 'muted' } } : {}),
    bucket('escrow', freelancer ? 'Secured for you' : 'In escrow', held, disputed.length ? { note: { text: `incl. ${formatInrShort(sum(disputed))} in dispute`, tone: 'dispute' } } : {}),
    bucket('released', freelancer ? 'Earned' : 'Released', ms.filter((m) => m.status === 'RELEASED')),
  ]
  if (sum(disputed) > 0) cols.push(bucket('disputed', 'Disputed', disputed))
  if (sum(refunded) > 0) cols.push(bucket('refunded', 'Refunded', refunded))
  return cols
}

/** Most recent window that has anything to show: a week, a month, else the lifetime view. */
function pickMode(txs: PrismTransaction[]): PrismMode {
  if (!txs.length) return 'OVERALL'
  const shows = (m: DateMode) => txs.some((t) => new Date(t.createdAt) >= windowStart(m)) || dateColumns(txs, spanOf(m), false).some((c) => c.paise > 0)
  return shows('7D') ? '7D' : shows('30D') ? '30D' : 'OVERALL'
}

/* ================================================================ geometry helpers */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setWidth(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width] as const
}

/**
 * Round rupee steps (₹50k, ₹1L …). Three or four intervals when that leaves under 45 % headroom
 * (₹1,05,000 → ₹0 · ₹50k · ₹1L · ₹1.5L); five finer ones only when the coarse scale would waste the plot.
 */
function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 100_00 * 4, step: 100_00 }
  const fit = (counts: number[]) => {
    let best = { top: Infinity, step: 0 }
    for (const n of counts) {
      const raw = max / n
      const mag = 10 ** Math.floor(Math.log10(raw))
      const step = ([1, 2, 2.5, 5, 10].find((s) => s * mag >= raw) ?? 10) * mag
      const top = Math.ceil(max / step) * step
      if (top < best.top) best = { top, step }
    }
    return best
  }
  const coarse = fit([3, 4])
  return coarse.top / max <= 1.45 ? coarse : fit([5])
}

const axisLabel = (paise: number) => formatInrAxis(paise).replace(' ', '')

const MODES: { id: PrismMode; label: string }[] = [
  { id: '7D', label: '7D' },
  { id: '30D', label: '30D' },
  { id: 'OVERALL', label: 'Overall' },
]

/** Least headroom above the axis top; the real headroom fits the callout. */
const CALLOUT_ROOM = 40
/** Callout height with two rows, and each extra row, note or hint. */
const CALLOUT_BASE_H = 118
const CALLOUT_LINE = 17
/** Air between a prism's top edge and its callout, the same for every column. */
const CALLOUT_GAP = 16
const MIN_PRISM = 18
const FLOOR = 5

/* ================================================================ chart */

export function EscrowPrismChart({ scope = 'overall', milestones, transactions, role, title = 'Escrow & transactions', hideTitle = false, subtitle, headingId, defaultMode, controlsSlot, className }: EscrowPrismChartProps) {
  const hoisted = controlsSlot !== undefined
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const freelancer = role === 'FREELANCER'
  const live = useMemo(() => milestones.filter((m) => m.status !== 'CANCELLED'), [milestones])
  const txs = useMemo(() => [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [transactions])

  const [picked, setPicked] = useState<PrismMode | null>(null)
  const mode = picked ?? defaultMode ?? pickMode(txs)
  // Start of the 30D period opened into its days, or null.
  const [drill, setDrill] = useState<number | null>(null)
  const drilled = mode === '30D' && drill !== null
  const drillable = mode === '30D' && !drilled
  const view = drilled ? `day-${drill}` : mode
  const columns = useMemo(
    () => (mode === 'OVERALL' ? lifetimeColumns(live, scope, freelancer) : dateColumns(txs, mode === '30D' && drill !== null ? daysOf(drill) : spanOf(mode), freelancer)),
    [mode, drill, live, txs, scope, freelancer],
  )

  // Headline: money that moved in the window, or over the contract's whole life.
  const span = mode === 'OVERALL' ? null : drilled ? daysOf(drill) : spanOf(mode)
  const from = span ? span.start.getTime() : -Infinity
  const until = drilled && span ? spanEnd(span).getTime() : Infinity
  const volume = txs.reduce((s, t) => {
    const at = new Date(t.createdAt).getTime()
    return at >= from && at < until ? s + t.amountPaise : s
  }, 0)
  const drillLabel = drilled && span ? rangeLabel(span.start, new Date(until - 1)) : ''
  const headline = mode === 'OVERALL' ? 'Lifetime transaction volume' : mode === '7D' ? 'Last 7 days activity' : drilled ? 'Activity in these 5 days' : 'Last 30 days activity'

  /* ---------------------------------------------------------------- focus */
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const found = columns.findIndex((c) => c.key === activeKey)
  const activeIndex = found < 0 ? null : found
  const focus = activeIndex === null ? null : columns[activeIndex]
  // Touch has no hover, so a tap toggles the callout and the callout's hint opens the period.
  const [touch, setTouch] = useState(false)
  const tapped = useRef(false) // the same fact for the click handler, current before the next render

  // A tap or click anywhere but a column (or the callout's hint) dismisses the callout.
  useEffect(() => {
    if (activeKey === null) return
    const away = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest(`[data-prism="${uid}"]`))) setActiveKey(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [activeKey, uid])

  // Opening or closing a period replaces the control that had keyboard focus; hand focus to its counterpart.
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    if (focusNext.current) document.getElementById(focusNext.current)?.focus()
    focusNext.current = null
  }, [view])
  const openPeriod = (key: string, keyboard: boolean) => {
    if (keyboard) focusNext.current = `${uid}-back`
    setActiveKey(null)
    setDrill(Number(key))
  }
  const closePeriod = (keyboard: boolean) => {
    if (keyboard) focusNext.current = `${uid}-col-${drill}`
    setActiveKey(null)
    setDrill(null)
  }

  /* ---------------------------------------------------------------- layout */
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const compact = width > 0 && width < 520
  const n = columns.length
  const gutter = compact ? 38 : 50
  const plotH = compact ? 272 : 300
  const axisH = 34 // same in every mode (Overall labels may wrap to two lines), so switching never moves the page
  const base = plotH - 10 // the floor line; room below it for the extruded floor plate
  const colW = width > 0 ? (width - gutter - 6) / n : 0
  const barW = colW * (compact ? 0.56 : 0.54)
  const dx = Math.max(3, Math.min(14, barW * 0.3))
  const dy = dx * 0.62
  const peak = Math.max(...columns.map((c) => c.paise))
  const scale = niceScale(peak)
  // Leave just enough room for the tallest callout this mode can show above the tallest prism, so every
  // callout fits above its own prism and nothing rescales on hover.
  const extraLines = Math.max(...columns.map((c) => c.rows.length - 2 + (c.note ? 1 : 0))) + (drillable ? 1 : 0)
  const need = dy + CALLOUT_GAP + CALLOUT_BASE_H + extraLines * CALLOUT_LINE
  const ratio = peak > 0 ? peak / scale.top : 0
  const scaleTop = Math.max(CALLOUT_ROOM, ratio > 0 ? base - (base - need) / ratio : 0)
  const yOf = (paise: number) => base - (paise / scale.top) * (base - scaleTop)
  const ticks = Array.from({ length: Math.round(scale.top / scale.step) + 1 }, (_, i) => i * scale.step)

  const prisms = columns.map((c, i) => {
    const h = c.paise > 0 ? Math.max(MIN_PRISM, base - yOf(c.paise)) : FLOOR
    const x = gutter + i * colW + (colW - barW - dx) / 2
    return { col: c, x, top: base - h, h, empty: c.paise <= 0 }
  })
  const fp = activeIndex === null ? null : prisms[activeIndex]

  // A phone has room for every other day label, counted back from today so today is always labelled.
  const every = mode === '7D' && compact ? 2 : 1
  // Period labels stay inside their own column and wrap ("18–22 / Dec"); the others may overhang a little.
  const labelW = drillable ? colW : Math.max(colW, 56)
  const showAxis = (i: number) => (n - 1 - i) % every === 0

  const move = (i: number) => document.getElementById(`${uid}-col-${columns[Math.min(n - 1, Math.max(0, i))].key}`)?.focus()

  const grow = reduce ? { duration: 0 } : { duration: 0.65, ease: EASE_OUT }

  const back = drilled && (
    <button
      id={`${uid}-back`}
      type="button"
      onClick={(e) => closePeriod(e.detail === 0)}
      className="relative -ml-1.5 inline-flex h-6 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs font-medium whitespace-nowrap text-indigo-700 transition-colors duration-150 ease-out outline-none after:absolute after:-inset-2 hover:bg-indigo-500/[0.08] focus-visible:ring-2 focus-visible:ring-indigo-500/60 dark:text-indigo-300 dark:hover:bg-indigo-400/[0.12]"
    >
      <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
      Back to 30D
    </button>
  )
  const range = (
    <Segmented
      label="Chart range"
      options={MODES}
      value={mode}
      onChange={(m) => {
        setPicked(m)
        setDrill(null)
        setActiveKey(null)
      }}
    />
  )

  return (
    <div className={className}>
      {/* ------------------------------------------------ header */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          {!hideTitle && (
            <h2 id={headingId} className="text-[15px] font-medium">
              {title}
            </h2>
          )}
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          <p className={cn('flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5', !hideTitle && 'mt-2')}>
            <Rupees text={formatInrShort(volume)} className="text-[30px] leading-none font-medium sm:text-[32px]" />
            <span className="text-xs text-muted-foreground">{hoisted && drilled ? `${drillLabel} · Daily breakdown` : headline}</span>
          </p>
        </div>
        {!hoisted && range}
      </div>

      {controlsSlot &&
        createPortal(
          <>
            {back}
            {range}
          </>,
          controlsSlot,
        )}

      {/* Sub-header: always takes its height, so opening a period never moves the plot. */}
      {!hoisted && (
        <div className="mt-2 flex h-6 items-center gap-2.5 text-xs whitespace-nowrap">
          {drilled && (
            <>
              {back}
              <span className="text-muted-foreground tabular">{drillLabel} · Daily breakdown</span>
            </>
          )}
        </div>
      )}

      {/* ------------------------------------------------ plot */}
      <div
        ref={wrapRef}
        className="relative w-full select-none"
        style={{ height: plotH + axisH }}
        role="group"
        aria-label={`${title}, ${mode === 'OVERALL' ? 'lifetime breakdown' : drilled ? `${drillLabel}, daily breakdown` : headline.toLowerCase()}`}
        onPointerLeave={(e) => e.pointerType !== 'touch' && setActiveKey(null)}
      >
        {width > 0 && (
          <>
            {/* Spotlight behind the focused column. */}
            {activeIndex !== null && (
              <div
                aria-hidden
                className="pointer-events-none absolute top-0 animate-in rounded-t-2xl bg-indigo-500/[0.06] transition-transform duration-200 ease-out fade-in motion-reduce:transition-none dark:bg-indigo-400/[0.09]"
                style={{ height: plotH + axisH, width: colW, transform: `translateX(${gutter + activeIndex * colW}px)` }}
              />
            )}

            <svg aria-hidden className="absolute inset-x-0 top-0 overflow-visible [--hatch-op:0.28] dark:[--hatch-op:0.18]" width={width} height={plotH}>
              <defs>
                <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="55%" stopColor="#818CF8" stopOpacity={0.78} />
                  <stop offset="100%" stopColor="#818CF8" stopOpacity={0.3} />
                </linearGradient>
                <linearGradient id={`${uid}-side`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#4338CA" />
                  <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.42} />
                </linearGradient>
                <linearGradient id={`${uid}-flow`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity={0.12} />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id={`${uid}-fade`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#fff" />
                  <stop offset="100%" stopColor="#fff" stopOpacity={0.25} />
                </linearGradient>
                <mask id={`${uid}-hatchmask`} maskContentUnits="objectBoundingBox">
                  <rect width="1" height="1" fill={`url(#${uid}-fade)`} />
                </mask>
                <pattern id={`${uid}-hatch`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="1.6" style={{ strokeOpacity: 'var(--hatch-op)' }} />
                </pattern>
              </defs>

              {/* Y axis: rupee prices on airy hairlines. */}
              {ticks.map((t) => (
                <g key={t}>
                  <line
                    x1={gutter}
                    x2={width}
                    y1={yOf(t)}
                    y2={yOf(t)}
                    stroke="currentColor"
                    strokeDasharray={t === 0 ? undefined : '3 5'}
                    className={t === 0 ? 'text-slate-900/[0.12] dark:text-white/[0.12]' : 'text-slate-900/[0.06] dark:text-white/[0.06]'}
                  />
                  <text x={0} y={yOf(t)} dy="0.32em" className={cn('fill-muted-foreground tabular', compact ? 'text-[10px]' : 'text-[11px]')}>
                    {axisLabel(t)}
                  </text>
                </g>
              ))}

              {/* Receding floor plane, so the prisms stand on something. */}
              <polygon points={`${gutter},${base} ${gutter + dx},${base - dy} ${width},${base - dy} ${width - dx},${base}`} className="fill-indigo-500/[0.04] dark:fill-indigo-400/[0.05]" />

              {/* Lifetime steps: translucent depth from each prism's back edge down to the next. */}
              {mode === 'OVERALL' &&
                prisms.slice(0, -1).map((a, i) => {
                  const b = prisms[i + 1]
                  return (
                    <motion.polygon
                      key={`${mode}-flow-${i}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ ...grow, delay: reduce ? 0 : 0.3 }}
                      points={`${a.x + barW + dx},${a.top - dy} ${b.x},${b.top} ${b.x},${base} ${a.x + barW + dx},${base - dy}`}
                      fill={`url(#${uid}-flow)`}
                    />
                  )
                })}

              {prisms.map((p, i) => {
                const on = i === activeIndex
                const { x, top } = p
                const r = x + barW
                return (
                  <motion.g
                    key={`${view}-${p.col.key}`}
                    initial={reduce ? false : { scaleY: 0, opacity: 0 }}
                    animate={{ scaleY: 1, opacity: 1 }}
                    transition={{ ...grow, delay: reduce ? 0 : Math.min(i, 12) * 0.035 }}
                    style={{ originY: 1, transformBox: 'fill-box' }}
                  >
                    <g className={cn('transition-opacity duration-200 ease-out', on || activeIndex === null ? 'opacity-100' : p.empty ? 'opacity-70' : 'opacity-[0.58]')}>
                      {/* Right side: the extruded depth, shaded deeper. */}
                      <polygon points={`${r},${top} ${r + dx},${top - dy} ${r + dx},${base - dy} ${r},${base}`} fill={`url(#${uid}-side)`} />
                      {/* Front face: gradient, then the 45° hatch fading toward the floor. */}
                      <rect x={x} y={top} width={barW} height={p.h} fill={`url(#${uid}-front)`} />
                      {!p.empty && <rect x={x} y={top} width={barW} height={p.h} fill={`url(#${uid}-hatch)`} mask={`url(#${uid}-hatchmask)`} />}
                      {/* Top bevel: light strikes from the top left. */}
                      <polygon points={`${x},${top} ${x + dx},${top - dy} ${r + dx},${top - dy} ${r},${top}`} className={on ? 'fill-[#A5B4FC] dark:fill-[#818CF8]/45' : 'fill-[#C7D2FE] dark:fill-[#818CF8]/45'} />
                      <line x1={x + dx} y1={top - dy + 0.5} x2={r + dx} y2={top - dy + 0.5} stroke="#fff" strokeOpacity={0.9} className="dark:[stroke-opacity:0.35]" />
                      <line x1={x} y1={top + 0.5} x2={r} y2={top + 0.5} stroke="#fff" strokeOpacity={0.55} className="dark:[stroke-opacity:0.2]" />
                    </g>
                  </motion.g>
                )
              })}

              {/* Baseline tick under the focused prism. */}
              {fp && <rect x={fp.x} y={base + 4} width={barW + dx} height={2} rx={1} fill="#6366F1" className="animate-in transition-[x] duration-200 ease-out fade-in motion-reduce:transition-none" />}
            </svg>

            {/* X axis: dates, or lifetime buckets. */}
            {prisms.map((p, i) =>
              showAxis(i) ? (
                <span
                  key={`ax-${p.col.key}`}
                  aria-hidden
                  className={cn(
                    'pointer-events-none absolute line-clamp-2 text-center leading-[14px] tabular transition-colors duration-200 ease-out',
                    compact ? 'text-[10px]' : 'text-[11px]',
                    i === activeIndex ? 'font-medium text-foreground' : 'text-muted-foreground',
                  )}
                  style={{ top: plotH + 2, left: gutter + i * colW + (colW - labelW) / 2, width: labelW }}
                >
                  {p.col.axis}
                </span>
              ) : null,
            )}

            {/* Hit areas: one column each; roving focus (today first), arrow keys move between them. */}
            {prisms.map((p, i) => (
              <button
                key={`hit-${p.col.key}`}
                id={`${uid}-col-${p.col.key}`}
                type="button"
                data-prism={uid}
                tabIndex={i === (activeIndex ?? n - 1) ? 0 : -1}
                aria-label={drillable ? `${p.col.aria}. View daily breakdown` : p.col.aria}
                onPointerDown={(e) => {
                  tapped.current = e.pointerType === 'touch'
                  setTouch(tapped.current)
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'touch') return
                  setTouch(false)
                  setActiveKey(p.col.key)
                }}
                onPointerLeave={(e) => e.pointerType !== 'touch' && setActiveKey(null)}
                onClick={(e) => {
                  const keyboard = e.detail === 0
                  if (tapped.current && !keyboard) setActiveKey(activeKey === p.col.key ? null : p.col.key)
                  else if (drillable) openPeriod(p.col.key, keyboard)
                }}
                // Keyboard focus only: a click or tap also focuses the button and must not open the callout.
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActiveKey(p.col.key)}
                onBlur={(e) => {
                  // Tapping the callout's hint takes focus first; the callout has to survive until the click.
                  if (e.relatedTarget?.closest(`[data-prism="${uid}"]`)) return
                  setActiveKey((k) => (k === p.col.key ? null : k))
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    move(i + (e.key === 'ArrowRight' ? 1 : -1))
                  } else if (e.key === 'Escape') setActiveKey(null)
                }}
                className={cn('absolute top-0 rounded-t-2xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-inset', drillable ? 'cursor-pointer' : 'cursor-default')}
                style={{ left: gutter + i * colW, width: colW, height: plotH + axisH }}
              />
            ))}

            {fp && focus && (
              <Callout
                col={focus}
                cx={fp.x + (barW + dx) / 2}
                bottom={fp.top - dy - CALLOUT_GAP}
                min={gutter}
                max={width}
                hint={drillable ? (touch ? 'Tap to view daily breakdown' : 'Click to view daily breakdown') : undefined}
                onHint={touch ? () => openPeriod(focus.key, false) : undefined}
                owner={uid}
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ================================================================ callout */

/**
 * Newsreader figure on a white (light) or obsidian (dark) card. Its bottom edge sits at `bottom`, so the gap to
 * its own prism is constant whatever its neighbours do; it is centred on `cx` and clamped between `min` and `max`.
 */
function Callout({ col, cx, bottom, min, max, hint, onHint, owner }: { col: Column; cx: number; bottom: number; min: number; max: number; hint?: string; onHint?: () => void; owner: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (el) setSize({ w: el.offsetWidth, h: el.offsetHeight })
  }, [col, hint, max])
  // Slide only once the first measured position is in place; otherwise it would glide in from the corner.
  const [placed, setPlaced] = useState(false)
  useLayoutEffect(() => {
    if (size.w && ref.current?.offsetWidth) setPlaced(true) // the read commits that position
  }, [size.w])
  const left = Math.max(min, Math.min(cx - size.w / 2, max - size.w))
  const hintText = (
    <>
      {hint} <span aria-hidden>→</span>
    </>
  )

  return (
    <div
      ref={ref}
      data-callout
      className={cn(
        'pointer-events-none absolute top-0 left-0 z-20 min-w-[168px] rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-slate-900 shadow-md dark:border-white/10 dark:bg-[#181822] dark:text-white dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]',
        placed ? 'transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none' : 'opacity-0',
      )}
      style={{ transform: `translate3d(${left}px, ${bottom - size.h}px, 0)` }}
    >
      {/* The column's own label already says all of this to a screen reader. */}
      <div aria-hidden>
        <p className="text-[11px] whitespace-nowrap text-slate-500 dark:text-zinc-400">{col.caption}</p>
        <Rupees text={formatInrShort(col.paise)} className="mt-0.5 block text-[20px] leading-tight font-medium" />
        <div className="mt-1.5 space-y-0.5 border-t border-slate-900/[0.06] pt-1.5 text-[11px] dark:border-white/[0.08]">
          {col.rows.map((r) => (
            <p key={r.label} className="flex items-center justify-between gap-4 whitespace-nowrap">
              <span className="text-slate-500 dark:text-zinc-400">{r.label}</span>
              <span className="font-medium tabular">{r.value}</span>
            </p>
          ))}
          {col.note && <p className={cn('whitespace-nowrap tabular', col.note.tone === 'dispute' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-zinc-400')}>{col.note.text}</p>}
        </div>
      </div>
      {hint &&
        (onHint ? (
          <button type="button" data-prism={owner} onClick={onHint} className="pointer-events-auto relative mt-0.5 block text-[11px] whitespace-nowrap text-slate-500 after:absolute after:-inset-x-3 after:-inset-y-2.5 dark:text-zinc-400">
            {hintText}
          </button>
        ) : (
          <p aria-hidden className="mt-0.5 text-[11px] whitespace-nowrap text-slate-500 dark:text-zinc-400">
            {hintText}
          </p>
        ))}
    </div>
  )
}
