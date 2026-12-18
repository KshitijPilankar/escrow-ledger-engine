import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LayoutGroup, motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from 'cn'
import { ChartTooltipCard, ChartTooltipRow } from '@/components/chart-tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import type { AuditViewRow } from '@/lib/api'
import { auditActionLabel } from '@/lib/domain'
import { GLIDE } from '@/lib/motion'

type Mode = 'DAY' | 'HOUR'

interface Bucket {
  key: number
  label: string
  title: string
  count: number
  actions: [string, number][]
}

const HOUR_MS = 3_600_000
const dayShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const dayLong = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const hourFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', hour12: true })

function startOfDay(t: number) {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

function startOfHour(t: number) {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()).getTime()
}

/** Escrow events from the audit trail, bucketed per local day (last 14) or per hour (last 24). */
function bucketize(rows: AuditViewRow[], mode: Mode, now = Date.now()): Bucket[] {
  const span = mode === 'DAY' ? 14 : 24
  const out: Bucket[] = []
  const tallies: Map<string, number>[] = []
  if (mode === 'DAY') {
    const today = startOfDay(now)
    for (let i = span - 1; i >= 0; i--) {
      const d = new Date(today)
      d.setDate(d.getDate() - i)
      out.push({ key: d.getTime(), label: dayShort.format(d), title: dayLong.format(d), count: 0, actions: [] })
    }
  } else {
    const thisHour = startOfHour(now)
    for (let i = span - 1; i >= 0; i--) {
      const t = thisHour - i * HOUR_MS
      const end = new Date(t + HOUR_MS)
      out.push({ key: t, label: hourFmt.format(t), title: `${dayShort.format(t)} · ${hourFmt.format(t)} – ${hourFmt.format(end)}`, count: 0, actions: [] })
    }
  }
  const index = new Map(out.map((b, i) => [b.key, i]))
  for (const r of rows) {
    const t = new Date(r.createdAt).getTime()
    const i = index.get(mode === 'DAY' ? startOfDay(t) : startOfHour(t))
    if (i === undefined) continue
    out[i].count++
    const tally = (tallies[i] ??= new Map())
    tally.set(r.action, (tally.get(r.action) ?? 0) + 1)
  }
  out.forEach((b, i) => {
    b.actions = [...(tallies[i] ?? new Map<string, number>())].sort((a, z) => z[1] - a[1]).slice(0, 3)
  })
  return out
}

function ActivityTooltip({ active, payload }: { active?: boolean; payload?: { payload: Bucket }[] }) {
  if (!active || !payload?.length) return null
  const b = payload[0].payload
  return (
    <ChartTooltipCard title={b.title}>
      <ChartTooltipRow label="Escrow events" value={b.count} swatch={<span className="size-2 rounded-sm bg-[#818cf8]" />} />
      {b.actions.map(([action, n]) => (
        <ChartTooltipRow key={action} label={<span className="max-w-40 truncate pl-3.5">{auditActionLabel(action)}</span>} value={n} />
      ))}
    </ChartTooltipCard>
  )
}

/**
 * Vertical activity bars built only from real `/api/inspector/audit` timestamps. The full version
 * (Inspector) toggles days and hours; the compact one (Overview) shows the last 14 days.
 */
export function ActivityChart({ rows, compact = false, className }: { rows: AuditViewRow[] | null; compact?: boolean; className?: string }) {
  const [mode, setMode] = useState<Mode>('DAY')
  const [hover, setHover] = useState<number | null>(null)
  const effective: Mode = compact ? 'DAY' : mode
  const buckets = useMemo(() => (rows ? bucketize(rows, effective) : []), [rows, effective])
  const total = buckets.reduce((s, b) => s + b.count, 0)
  const peak = buckets.reduce<Bucket | null>((m, b) => (b.count > (m?.count ?? 0) ? b : m), null)

  return (
    <section className={cn('min-w-0 rounded-2xl border bg-card p-5 shadow-xs', className)} aria-labelledby={compact ? 'activity-compact-title' : 'activity-title'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={compact ? 'activity-compact-title' : 'activity-title'} className="text-base font-medium">
            Escrow activity
          </h2>
          <p className="text-xs text-muted-foreground">
            {rows === null
              ? 'Reading the audit trail…'
              : `${total} event${total === 1 ? '' : 's'} in the last ${effective === 'DAY' ? '14 days' : '24 hours'}${peak ? ` · busiest ${effective === 'DAY' ? peak.title : peak.label}` : ''}`}
          </p>
        </div>
        {compact ? (
          <Link to="/inspector" className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground">
            Audit trail <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        ) : (
          <LayoutGroup id="activity-mode">
            <div className="inline-grid grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Bucket size">
              {(
                [
                  ['DAY', '14 days'],
                  ['HOUR', '24 hours'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={mode === k}
                  onClick={() => setMode(k)}
                  className={cn('relative rounded-md px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50', mode === k ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
                >
                  {mode === k && <motion.span layoutId="activity-mode-pill" transition={GLIDE} className="absolute inset-0 rounded-md bg-card shadow-sm ring-1 ring-border dark:bg-white/10" />}
                  <span className="relative">{label}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
        )}
      </div>

      <div className={cn('mt-4 w-full', compact ? 'h-28' : 'h-48')}>
        {rows === null ? (
          <Skeleton className="h-full rounded-xl" />
        ) : total === 0 ? (
          <div className="grid h-full place-items-center rounded-xl border border-dashed text-center text-sm text-muted-foreground">No escrow events in this window yet.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={buckets} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap={compact ? '22%' : '18%'} onMouseLeave={() => setHover(null)}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                interval={compact ? 'preserveStartEnd' : effective === 'DAY' ? 1 : 3}
                minTickGap={8}
              />
              <YAxis hide={compact} allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
              <Tooltip content={<ActivityTooltip />} cursor={{ fill: 'var(--foreground)', fillOpacity: 0.04 }} isAnimationActive={false} />
              <Bar
                dataKey="count"
                radius={[4, 4, 1, 1]}
                isAnimationActive
                animationDuration={600}
                animationEasing="ease-out"
                onMouseEnter={(_, i) => setHover(i)}
                maxBarSize={compact ? 18 : 28}
              >
                {buckets.map((b, i) => (
                  <Cell key={b.key} fill="var(--chart-1)" fillOpacity={hover === null || hover === i ? (b.count ? 0.9 : 0.25) : 0.35} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  )
}
