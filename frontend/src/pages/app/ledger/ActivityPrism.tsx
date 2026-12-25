/*
 * Audit activity as compact 3D hatched prisms, in the drawing style of the Overview's EscrowPrismChart.
 * It reads the rows the table shows. 7D and 14D are one prism per calendar day; By hour folds the last
 * 14 days into the hours of the day. A bucket with no events is a flat plinth with no callout.
 */
import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import type { AuditViewRow } from '@/lib/api'
import { auditActionLabel } from '@/lib/domain'
import { EASE_OUT } from '@/lib/motion'
import { Segmented, SURFACE } from '../overview/parts'

type Mode = '7D' | '14D' | 'HOUR'

const MODES: { id: Mode; label: string }[] = [
  { id: '7D', label: '7D' },
  { id: '14D', label: '14D' },
  { id: 'HOUR', label: 'By hour' },
]

interface Bucket {
  key: number
  axis: string
  title: string
  count: number
  actions: [string, number][]
}

const dayShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

/** 0 → "12 AM", 14 → "2 PM". */
const clock = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`

const startOfDay = (t: number) => new Date(t).setHours(0, 0, 0, 0)

const events = (n: number) => `${n} ${n === 1 ? 'event' : 'events'}`

function bucketize(rows: AuditViewRow[], mode: Mode, now = Date.now()): Bucket[] {
  const span = mode === '7D' ? 7 : 14
  const first = new Date(startOfDay(now))
  first.setDate(first.getDate() - (span - 1))

  const out: Bucket[] =
    mode === 'HOUR'
      ? Array.from({ length: 24 }, (_, h) => ({ key: h, axis: clock(h), title: `${clock(h)}–${clock(h + 1)}`, count: 0, actions: [] }))
      : Array.from({ length: span }, (_, i) => {
          const d = new Date(first)
          d.setDate(d.getDate() + i)
          return { key: d.getTime(), axis: dayShort.format(d), title: dayShort.format(d), count: 0, actions: [] }
        })

  const index = new Map(out.map((b, i) => [b.key, i]))
  const tallies = out.map(() => new Map<string, number>())
  for (const r of rows) {
    const t = new Date(r.createdAt).getTime()
    if (t < first.getTime()) continue
    const i = index.get(mode === 'HOUR' ? new Date(t).getHours() : startOfDay(t))
    if (i === undefined) continue
    out[i].count++
    tallies[i].set(r.action, (tallies[i].get(r.action) ?? 0) + 1)
  }
  out.forEach((b, i) => (b.actions = [...tallies[i]].sort((a, z) => z[1] - a[1])))
  return out
}

/** Whole-number steps with room above a lone event: a peak of 1 reads 0, 1, 2. */
function countScale(peak: number): { top: number; step: number } {
  if (peak <= 2) return { top: 2, step: 1 }
  const raw = peak / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, Math.ceil(([1, 2, 5, 10].find((s) => s * mag >= raw) ?? 10) * mag))
  return { top: Math.ceil(peak / step) * step, step }
}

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

const PLOT = 150
const AXIS = 24
const BASE = PLOT - 6
const HEADROOM = 16
const GUTTER = 24
const CALLOUT_W = 232

/** Sits beside its bar, level with the bar's top, and never leaves the plot box (so never the controls above it). */
function Callout({ bucket, left, top: anchor }: { bucket: Bucket; left: number; top: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (el) el.style.top = `${Math.max(0, Math.min(anchor, PLOT + AXIS - el.offsetHeight))}px`
  }, [anchor, bucket])
  const top = bucket.actions.slice(0, 3)
  const rest = bucket.count - top.reduce((s, [, n]) => s + n, 0)
  return (
    <div
      ref={ref}
      data-slot="activity-tooltip"
      aria-hidden
      className="pointer-events-none absolute z-30 animate-in rounded-xl border border-slate-200/80 bg-white px-3 py-2.5 text-xs text-slate-900 shadow-md duration-150 fade-in motion-reduce:animate-none dark:border-white/10 dark:bg-[#181822] dark:text-white dark:shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]"
      style={{ left, width: CALLOUT_W }}
    >
      <p className="text-[11px] text-slate-500 tabular dark:text-zinc-400">{bucket.title}</p>
      <p className="editorial-serif mt-0.5 text-[20px] leading-tight tabular">{events(bucket.count)}</p>
      <ul className="mt-1.5 space-y-0.5 border-t border-slate-900/[0.06] pt-1.5 text-[11px] dark:border-white/[0.08]">
        {top.map(([action, n]) => (
          <li key={action} className="flex justify-between gap-4">
            <span className="min-w-0 text-pretty text-slate-500 dark:text-zinc-400">{auditActionLabel(action)}</span>
            <span className="font-medium tabular">{n}</span>
          </li>
        ))}
        {rest > 0 && (
          <li className="text-slate-500 tabular dark:text-zinc-400">
            + {rest} other {rest === 1 ? 'event' : 'events'}
          </li>
        )}
      </ul>
    </div>
  )
}

function Plot({ buckets, mode }: { buckets: Bucket[]; mode: Mode }) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const [ref, width] = useWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)

  const n = buckets.length
  const colW = width > 0 ? (width - GUTTER - 4) / n : 0
  const barW = Math.min(46, colW * 0.56)
  const dx = Math.max(2, Math.min(11, barW * 0.3))
  const dy = dx * 0.62
  const scale = countScale(Math.max(...buckets.map((b) => b.count)))
  const yOf = (v: number) => BASE - (v / scale.top) * (BASE - HEADROOM)
  const ticks = Array.from({ length: Math.round(scale.top / scale.step) + 1 }, (_, i) => i * scale.step)
  const prisms = buckets.map((b, i) => {
    const h = b.count > 0 ? Math.max(10, BASE - yOf(b.count)) : 4
    return { bucket: b, x: GUTTER + i * colW + (colW - barW - dx) / 2, top: BASE - h, h, empty: b.count === 0 }
  })
  const on = active === null ? null : prisms.find((p) => p.bucket.key === active && !p.empty)
  // Labels need about 44 px each. Days count back from today so today is named; hours start at midnight.
  const every = colW > 0 ? Math.max(1, Math.ceil(44 / colW)) : 1
  const labelled = (i: number) => (mode === 'HOUR' ? i % Math.max(every, 3) === 0 : (n - 1 - i) % every === 0)

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height: PLOT + AXIS }} onPointerLeave={(e) => e.pointerType !== 'touch' && setActive(null)}>
      {width > 0 && (
        <>
          <svg aria-hidden className="absolute inset-x-0 top-0 overflow-visible [--hatch-op:0.28] dark:[--hatch-op:0.18]" width={width} height={PLOT}>
            <defs>
              <linearGradient id={`${uid}-front`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366F1" />
                <stop offset="55%" stopColor="#818CF8" stopOpacity={0.82} />
                <stop offset="100%" stopColor="#818CF8" stopOpacity={0.42} />
              </linearGradient>
              <linearGradient id={`${uid}-side`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4338CA" />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.55} />
              </linearGradient>
              <pattern id={`${uid}-hatch`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="1.6" style={{ strokeOpacity: 'var(--hatch-op)' }} />
              </pattern>
            </defs>

            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={GUTTER}
                  x2={width}
                  y1={yOf(t)}
                  y2={yOf(t)}
                  stroke="currentColor"
                  strokeDasharray={t === 0 ? undefined : '3 5'}
                  className={t === 0 ? 'text-slate-900/[0.12] dark:text-white/[0.12]' : 'text-slate-900/[0.07] dark:text-white/[0.07]'}
                />
                <text x={0} y={yOf(t)} dy="0.32em" className="fill-muted-foreground text-[11px] tabular">
                  {t}
                </text>
              </g>
            ))}

            <polygon points={`${GUTTER},${BASE} ${GUTTER + dx},${BASE - dy} ${width},${BASE - dy} ${width - dx},${BASE}`} className="fill-indigo-500/[0.04] dark:fill-indigo-400/[0.05]" />

            {prisms.map(({ bucket, x, top, h, empty }, i) => {
              const r = x + barW
              const lit = on?.bucket.key === bucket.key
              const side = `${r},${top} ${r + dx},${top - dy} ${r + dx},${BASE - dy} ${r},${BASE}`
              const bevel = `${x},${top} ${x + dx},${top - dy} ${r + dx},${top - dy} ${r},${top}`
              if (empty)
                return (
                  <g key={`${mode}-${bucket.key}`}>
                    <polygon points={side} className="fill-indigo-500/25 dark:fill-indigo-400/20" />
                    <rect x={x} y={top} width={barW} height={h} className="fill-indigo-500/[0.16] dark:fill-indigo-400/[0.16]" />
                    <polygon points={bevel} className="fill-indigo-500/10 dark:fill-indigo-400/[0.11]" />
                  </g>
                )
              return (
                <motion.g
                  key={`${mode}-${bucket.key}`}
                  initial={reduce ? false : { scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={reduce ? { duration: 0 } : { duration: 0.6, ease: EASE_OUT, delay: Math.min(i, 12) * 0.03 }}
                  style={{ originY: 1, transformBox: 'fill-box' }}
                >
                  <g className={cn('transition-opacity duration-200 ease-out', !on || lit ? 'opacity-100' : 'opacity-[0.55]')}>
                    <polygon points={side} fill={`url(#${uid}-side)`} />
                    <rect x={x} y={top} width={barW} height={h} fill={`url(#${uid}-front)`} />
                    <rect x={x} y={top} width={barW} height={h} fill={`url(#${uid}-hatch)`} />
                    <polygon points={bevel} className={lit ? 'fill-[#A5B4FC] dark:fill-[#A5B4FC]/70' : 'fill-[#C7D2FE] dark:fill-[#818CF8]/55'} />
                    <line x1={x} y1={top + 0.5} x2={r} y2={top + 0.5} stroke="#fff" strokeOpacity={0.55} className="dark:[stroke-opacity:0.2]" />
                  </g>
                </motion.g>
              )
            })}
          </svg>

          {prisms.map((p, i) =>
            labelled(i) ? (
              <span
                key={`ax-${p.bucket.key}`}
                aria-hidden
                className={cn('pointer-events-none absolute -translate-x-1/2 text-[11px] whitespace-nowrap tabular', on?.bucket.key === p.bucket.key ? 'font-medium text-foreground' : 'text-muted-foreground')}
                // Held inside the plot at both ends.
                style={{ top: PLOT + 4, left: Math.max(GUTTER + 18, Math.min(p.x + (barW + dx) / 2, width - 20)) }}
              >
                {p.bucket.axis}
              </span>
            ) : null,
          )}

          {/* Only buckets with events take the pointer or keyboard. */}
          {prisms.map((p, i) =>
            p.empty ? null : (
              <button
                key={`hit-${p.bucket.key}`}
                type="button"
                aria-label={`${p.bucket.title}: ${events(p.bucket.count)}, ${p.bucket.actions.map(([a, c]) => `${c} ${auditActionLabel(a)}`).join(', ')}`}
                onPointerEnter={(e) => e.pointerType !== 'touch' && setActive(p.bucket.key)}
                onPointerLeave={(e) => e.pointerType !== 'touch' && setActive(null)}
                onClick={() => setActive(p.bucket.key)}
                onFocus={() => setActive(p.bucket.key)}
                onBlur={() => setActive(null)}
                onKeyDown={(e) => e.key === 'Escape' && setActive(null)}
                className="absolute top-0 cursor-default rounded-t-xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60 focus-visible:ring-inset"
                style={{ left: GUTTER + i * colW, width: colW, height: PLOT + AXIS }}
              />
            ),
          )}

          {on && (
            <Callout
              bucket={on.bucket}
              // Right half of the chart opens leftwards, left half rightwards.
              left={Math.max(0, Math.min(on.x + (barW + dx) / 2 > width / 2 ? on.x - CALLOUT_W - 8 : on.x + barW + dx + 8, width - CALLOUT_W))}
              top={on.top - dy}
            />
          )}
        </>
      )}
    </div>
  )
}

export function ActivityPrism({ rows }: { rows: AuditViewRow[] | null }) {
  const [mode, setMode] = useState<Mode>('7D')
  const buckets = useMemo(() => (rows ? bucketize(rows, mode) : []), [rows, mode])
  const counted = buckets.reduce((s, b) => s + b.count, 0)
  const filled = buckets.filter((b) => b.count > 0)
  const busiest = filled.length >= 2 ? filled.reduce((m, b) => (b.count > m.count ? b : m)) : null
  const older = (rows?.length ?? 0) - counted
  const summary = [
    mode === 'HOUR' ? `${events(counted)} by hour of day (last 14 days)` : `${events(counted)} in the last ${mode === '7D' ? 7 : 14} days`,
    busiest && `busiest ${busiest.axis}`,
    older > 0 && `${older} older in the table`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <section className={cn(SURFACE, 'min-w-0 px-5 py-4')} aria-labelledby="activity-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="activity-title" className="text-sm font-medium">
            Escrow activity
          </h2>
          <p data-slot="activity-summary" className="text-xs text-muted-foreground tabular">
            {rows === null ? 'Reading the audit trail…' : summary}
          </p>
        </div>
        <Segmented label="Chart range" options={MODES} value={mode} onChange={setMode} />
      </div>
      <div className="mt-3">
        {rows === null ? <Skeleton className="rounded-xl" style={{ height: PLOT + AXIS }} /> : <Plot key={mode} buckets={buckets} mode={mode} />}
      </div>
    </section>
  )
}
