/*
 * EscrowPrismChart: escrow money as 3D extruded, hatched prisms (after the Hectra payments breakdown).
 * Reusable: the Overview passes every live milestone and ledger movement; a contract page passes one
 * contract's milestones and movements with scope="contract" and gets the same chart.
 *
 * Three modes, one fixed height so switching never shifts the page:
 *  - 7D: one prism per calendar day. 30D: six 5-day periods ending today, so the prisms keep the same wide
 *    proportions. Height = money held in escrow when the day or period closes; the callout adds what was
 *    locked and released in it. Nothing held is a thin floor plate.
 *  - Overall: lifetime buckets (Contracted, Total funded, In escrow, Released, plus Disputed / Refunded
 *    only when above ₹0), each with its milestone count and share of the contracted total.
 *
 * Each prism is an oblique projection: a hatched front face, a lit top bevel and a shaded right side.
 * The focused column gets a full-height spotlight, a 2 px baseline tick and a Newsreader callout;
 * hover, focus (arrow keys move it) or a click moves the focus.
 */
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { formatInrAxis, formatInrShort, type LedgerViewRow, type MilestoneDto, type UserRole } from '@/lib/api'
import { EASE_OUT } from '@/lib/motion'
import { plural } from './model'
import { Rupees, Segmented } from './parts'

/* ================================================================ public props */

export type PrismMode = '7D' | '30D' | 'OVERALL'

/** The fields the chart reads; full MilestoneResponse / LedgerViewRow objects fit as they are. */
export type PrismMilestone = Pick<MilestoneDto, 'status' | 'amountPaise' | 'contractId'>
export type PrismTransaction = Pick<LedgerViewRow, 'type' | 'amountPaise' | 'createdAt'>

export interface EscrowPrismChartProps {
  /** "overall" counts across contracts (Overview); "contract" is one contract (contract page). */
  scope?: 'overall' | 'contract'
  /** Cancelled milestones are ignored. */
  milestones: PrismMilestone[]
  transactions: PrismTransaction[]
  /** Freelancers read "Secured for you" and "Earned". */
  role?: UserRole
  title?: string
  subtitle?: string
  /** id for the title, so the surrounding section can be labelled by it. */
  headingId?: string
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

/** One column per day or period; height is the escrow balance when it closes. `txs` is oldest first. */
function dateColumns(txs: PrismTransaction[], mode: DateMode, freelancer: boolean): Column[] {
  const { count, days } = WINDOWS[mode]
  const when = days === 1 ? 'on this day' : 'in period'
  const start = windowStart(mode)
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
  const shows = (m: DateMode) => txs.some((t) => new Date(t.createdAt) >= windowStart(m)) || dateColumns(txs, m, false).some((c) => c.paise > 0)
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

/** Least headroom above the axis top; the real headroom fits the callout (a too-tall one moves beside its prism). */
const CALLOUT_ROOM = 40
/** Callout height with two rows, and each extra row or note. */
const CALLOUT_BASE_H = 118
const CALLOUT_LINE = 17
const MIN_PRISM = 18
const FLOOR = 5
/** Air between the floor line and the callout of an empty column. */
const PLATE_CLEARANCE = 84

/* ================================================================ chart */

export function EscrowPrismChart({ scope = 'overall', milestones, transactions, role, title = 'Escrow & transactions', subtitle, headingId, defaultMode, className }: EscrowPrismChartProps) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const freelancer = role === 'FREELANCER'
  const live = useMemo(() => milestones.filter((m) => m.status !== 'CANCELLED'), [milestones])
  const txs = useMemo(() => [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [transactions])

  const [picked, setPicked] = useState<PrismMode | null>(null)
  const mode = picked ?? defaultMode ?? pickMode(txs)
  const columns = useMemo(
    () => (mode === 'OVERALL' ? lifetimeColumns(live, scope, freelancer) : dateColumns(txs, mode, freelancer)),
    [mode, live, txs, scope, freelancer],
  )

  // Headline: money that moved in the window, or over the contract's whole life.
  const since = mode === 'OVERALL' ? -Infinity : windowStart(mode).getTime()
  const volume = txs.filter((t) => new Date(t.createdAt).getTime() >= since).reduce((s, t) => s + t.amountPaise, 0)
  const headline = mode === 'OVERALL' ? 'Lifetime transaction volume' : mode === '7D' ? 'Last 7 days activity' : 'Last 30 days activity'

  /* ---------------------------------------------------------------- focus */
  const defaultFocus = mode === 'OVERALL' ? (columns.find((c) => c.key === 'escrow')?.key ?? columns[0].key) : columns[columns.length - 1].key
  const [pinnedBy, setPinnedBy] = useState<{ mode: PrismMode; key: string } | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const pinned = pinnedBy?.mode === mode && columns.some((c) => c.key === pinnedBy.key) ? pinnedBy.key : defaultFocus
  const activeKey = hover && columns.some((c) => c.key === hover) ? hover : pinned
  const activeIndex = Math.max(0, columns.findIndex((c) => c.key === activeKey))
  const focus = columns[activeIndex]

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
  // Leave just enough room for the tallest callout this mode can show above the tallest prism, so the
  // callout never covers a neighbour and nothing rescales on hover.
  const extraLines = Math.max(...columns.map((c) => c.rows.length - 2 + (c.note ? 1 : 0)))
  const need = dy + 12 + CALLOUT_BASE_H + extraLines * CALLOUT_LINE
  const ratio = peak > 0 ? peak / scale.top : 0
  const scaleTop = Math.max(CALLOUT_ROOM, ratio > 0 ? base - (base - need) / ratio : 0)
  const yOf = (paise: number) => base - (paise / scale.top) * (base - scaleTop)
  const ticks = Array.from({ length: Math.round(scale.top / scale.step) + 1 }, (_, i) => i * scale.step)

  const prisms = columns.map((c, i) => {
    const h = c.paise > 0 ? Math.max(MIN_PRISM, base - yOf(c.paise)) : FLOOR
    const x = gutter + i * colW + (colW - barW - dx) / 2
    return { col: c, x, top: base - h, h, empty: c.paise <= 0 }
  })
  const fp = prisms[activeIndex]

  // A phone has room for every other day label, counted back from today so today is always labelled.
  const every = mode === '7D' && compact ? 2 : 1
  // Period labels stay inside their own column and wrap ("18–22 / Dec"); the others may overhang a little.
  const labelW = mode === '30D' ? colW : Math.max(colW, 56)
  const showAxis = (i: number) => (n - 1 - i) % every === 0

  /* ---------------------------------------------------------------- callout (measured, clamped in the card) */
  const calloutRef = useRef<HTMLDivElement>(null)
  const [callout, setCallout] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = calloutRef.current
    if (el) setCallout({ w: el.offsetWidth, h: el.offsetHeight })
  }, [focus?.key, mode, width])
  // Slide only once the first measured position is in place; otherwise it would glide in from outside the card.
  const [placed, setPlaced] = useState(false)
  useLayoutEffect(() => {
    if (callout.w && calloutRef.current?.offsetWidth) setPlaced(true) // the read commits that position
  }, [callout.w])
  const cx = fp ? fp.x + (barW + dx) / 2 : 0
  const calloutX = Math.min(Math.max(cx - callout.w / 2, gutter), Math.max(0, width - callout.w)) // never over the ₹ axis
  // Sit above every prism the callout spans, not only the focused one, so it never covers a taller neighbour.
  const under = prisms.filter((p) => p.x < calloutX + callout.w && p.x + barW + dx > calloutX)
  const roof = Math.min(fp ? fp.top : base, ...under.map((p) => p.top))
  let calloutY = fp ? roof - dy - callout.h - 12 : 0
  // Over an empty floor plate the callout floats mid-plot instead of dropping onto the ₹0 line.
  if (fp?.empty) calloutY = Math.min(calloutY, base - callout.h - PLATE_CLEARANCE)
  let calloutLeft = calloutX
  if (fp && calloutY < -16) {
    // Too tall to sit above: beside the prism instead, on the side with more room, level with its top.
    const right = fp.x + barW + dx + 10
    const left = fp.x - 10 - callout.w
    calloutLeft = cx < width / 2 ? Math.min(right, width - callout.w) : Math.max(left, 0)
    calloutY = Math.min(Math.max(fp.top - dy, 0), base - callout.h - 6)
  } else calloutY = Math.max(0, calloutY)

  const move = (delta: number) => {
    const next = columns[Math.min(n - 1, Math.max(0, activeIndex + delta))]
    setHover(null)
    setPinnedBy({ mode, key: next.key })
    document.getElementById(`${uid}-col-${next.key}`)?.focus()
  }

  const grow = reduce ? { duration: 0 } : { duration: 0.65, ease: EASE_OUT }

  return (
    <div className={className}>
      {/* ------------------------------------------------ header */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <h2 id={headingId} className="text-[15px] font-medium">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <Rupees text={formatInrShort(volume)} className="text-[30px] leading-none font-medium sm:text-[32px]" />
            <span className="text-xs text-muted-foreground">{headline}</span>
          </p>
        </div>
        <Segmented
          label="Chart range"
          options={MODES}
          value={mode}
          onChange={(m) => {
            setPicked(m)
            setHover(null)
          }}
        />
      </div>

      {/* ------------------------------------------------ plot */}
      <div
        ref={wrapRef}
        className="relative mt-5 w-full select-none"
        style={{ height: plotH + axisH }}
        role="group"
        aria-label={`${title}, ${mode === 'OVERALL' ? 'lifetime breakdown' : headline.toLowerCase()}`}
        onMouseLeave={() => setHover(null)}
      >
        {width > 0 && (
          <>
            {/* Spotlight behind the focused column. */}
            <div
              aria-hidden
              className="pointer-events-none absolute top-0 rounded-t-2xl bg-indigo-500/[0.06] transition-[transform,width] duration-300 ease-out dark:bg-indigo-400/[0.09]"
              style={{ height: plotH + axisH, width: colW, transform: `translateX(${gutter + activeIndex * colW}px)` }}
            />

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
                    key={`${mode}-${p.col.key}`}
                    initial={reduce ? false : { scaleY: 0, opacity: 0 }}
                    animate={{ scaleY: 1, opacity: 1 }}
                    transition={{ ...grow, delay: reduce ? 0 : Math.min(i, 12) * 0.035 }}
                    style={{ originY: 1, transformBox: 'fill-box' }}
                  >
                    <g className={cn('transition-opacity duration-200 ease-out', on ? 'opacity-100' : p.empty ? 'opacity-70' : 'opacity-[0.58]')}>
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
              {fp && <rect x={fp.x} y={base + 4} width={barW + dx} height={2} rx={1} fill="#6366F1" className="transition-[x] duration-300 ease-out" />}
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

            {/* Hit areas: one column each; roving focus, arrow keys move between them. */}
            {prisms.map((p, i) => (
              <button
                key={`hit-${p.col.key}`}
                id={`${uid}-col-${p.col.key}`}
                type="button"
                tabIndex={i === activeIndex ? 0 : -1}
                aria-pressed={pinned === p.col.key}
                aria-label={p.col.aria}
                onClick={() => setPinnedBy({ mode, key: p.col.key })}
                onMouseEnter={() => setHover(p.col.key)}
                onFocus={() => setHover(p.col.key)}
                onBlur={() => setHover(null)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    move(e.key === 'ArrowRight' ? 1 : -1)
                  }
                }}
                className="absolute top-0 cursor-pointer rounded-t-2xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-inset"
                style={{ left: gutter + i * colW, width: colW, height: plotH + axisH }}
              />
            ))}

            {/* Callout: Newsreader figure inside the spotlight; white on Alabaster, obsidian on Obsidian. */}
            {focus && (
              <div
                ref={calloutRef}
                aria-hidden
                className={cn(
                  'pointer-events-none absolute top-0 left-0 min-w-[168px] rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-slate-900 shadow-md dark:border-white/10 dark:bg-[#181822] dark:text-white dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]',
                  placed ? 'transition-transform duration-300 ease-out' : 'opacity-0',
                )}
                style={{ transform: `translate3d(${calloutLeft}px, ${calloutY}px, 0)` }}
              >
                <p className="text-[11px] whitespace-nowrap text-slate-500 dark:text-zinc-400">{focus.caption}</p>
                <Rupees text={formatInrShort(focus.paise)} className="mt-0.5 block text-[20px] leading-tight font-medium" />
                <div className="mt-1.5 space-y-0.5 border-t border-slate-900/[0.06] pt-1.5 text-[11px] dark:border-white/[0.08]">
                  {focus.rows.map((r) => (
                    <p key={r.label} className="flex items-center justify-between gap-4 whitespace-nowrap">
                      <span className="text-slate-500 dark:text-zinc-400">{r.label}</span>
                      <span className="font-medium tabular">{r.value}</span>
                    </p>
                  ))}
                  {focus.note && <p className={cn('whitespace-nowrap tabular', focus.note.tone === 'dispute' ? 'text-amber-700 dark:text-amber-300' : 'text-slate-500 dark:text-zinc-400')}>{focus.note.text}</p>}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
