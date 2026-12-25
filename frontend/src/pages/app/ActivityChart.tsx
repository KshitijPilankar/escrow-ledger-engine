import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import type { AuditViewRow } from '@/lib/api'
import { auditActionLabel } from '@/lib/domain'
import { Segmented, SURFACE } from './overview/parts'

type Mode = 'DAY' | 'HOUR'

interface Bucket {
  key: number
  label: string
  title: string
  count: number
  actions: [string, number][]
}

const dayShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

/** 0 → "12 AM", 14 → "2 PM". */
const clock = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`

function startOfDay(t: number) {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Calendar days from the oldest event to today, never fewer than the 14 the day view draws. */
function daysCovered(rows: AuditViewRow[], now = Date.now()) {
  const oldest = rows.reduce((m, r) => Math.min(m, new Date(r.createdAt).getTime()), now)
  return Math.max(14, Math.round((startOfDay(now) - startOfDay(oldest)) / 86_400_000) + 1)
}

/**
 * Buckets for exactly the rows given, so the bars always add up to the table's count. By day covers
 * at least the last 14 days and reaches back to the oldest event; by hour is the hour of the day.
 */
function bucketize(rows: AuditViewRow[], mode: Mode, now = Date.now()): Bucket[] {
  const times = rows.map((r) => new Date(r.createdAt).getTime())
  const out: Bucket[] = []
  if (mode === 'DAY') {
    const last = new Date(startOfDay(times.reduce((m, t) => Math.max(m, t), now)))
    const first = new Date(last)
    first.setDate(first.getDate() - 13)
    const oldest = startOfDay(times.reduce((m, t) => Math.min(m, t), now))
    for (const d = new Date(Math.min(first.getTime(), oldest)); d <= last; d.setDate(d.getDate() + 1)) {
      out.push({ key: d.getTime(), label: dayShort.format(d), title: dayShort.format(d), count: 0, actions: [] })
    }
  } else {
    for (let h = 0; h < 24; h++) out.push({ key: h, label: clock(h), title: `${clock(h)}–${clock(h + 1)}`, count: 0, actions: [] })
  }
  const index = new Map(out.map((b, i) => [b.key, i]))
  const tallies = out.map(() => new Map<string, number>())
  const days = out.map(() => new Set<string>())
  rows.forEach((r, n) => {
    const i = index.get(mode === 'DAY' ? startOfDay(times[n]) : new Date(times[n]).getHours())!
    out[i].count++
    tallies[i].set(r.action, (tallies[i].get(r.action) ?? 0) + 1)
    days[i].add(dayShort.format(times[n]))
  })
  out.forEach((b, i) => {
    b.actions = [...tallies[i]].sort((a, z) => z[1] - a[1])
    // An hour that only ever saw one date can name it.
    if (mode === 'HOUR' && days[i].size === 1) b.title = `${[...days[i]][0]} · ${b.title}`
  })
  return out
}

function ActivityTooltip({ active, payload }: { active?: boolean; payload?: { payload: Bucket }[] }) {
  const b = payload?.[0]?.payload
  if (!active || !b?.count) return null
  const top = b.actions.slice(0, 3)
  const rest = b.count - top.reduce((s, [, n]) => s + n, 0)
  return (
    <div data-slot="activity-tooltip" className="min-w-48 rounded-lg border border-slate-900/10 bg-white px-3 py-2.5 text-xs text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#16161D] dark:text-zinc-100">
      <p className="font-medium tabular">{b.title}</p>
      <p className="mt-1 text-slate-600 tabular dark:text-zinc-400">
        {b.count} {b.count === 1 ? 'event' : 'events'}
      </p>
      <ul className="mt-2 space-y-1">
        {top.map(([action, n]) => (
          <li key={action} className="flex justify-between gap-4">
            <span>{auditActionLabel(action)}</span>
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

/** Vertical activity bars for the audit rows the table is showing, by day or by hour of day. */
export function ActivityChart({ rows, className }: { rows: AuditViewRow[] | null; className?: string }) {
  const [mode, setMode] = useState<Mode>('DAY')
  const [hover, setHover] = useState<number | null>(null)
  const buckets = useMemo(() => (rows ? bucketize(rows, mode) : []), [rows, mode])
  const total = rows?.length ?? 0
  const peak = buckets.reduce<Bucket | null>((m, b) => (b.count > (m?.count ?? 0) ? b : m), null)
  const active = buckets.filter((b) => b.count > 0).length
  const count = `${total} ${total === 1 ? 'event' : 'events'}`
  // By hour folds several dates into one day, so it says how far back it reaches.
  const scope = `last ${daysCovered(rows ?? [])} days`
  // "Busiest" only means something when there is more than one bar to compare.
  const summary =
    !peak ? count
    : active === 1 ? `${count} · ${peak.label}${mode === 'HOUR' ? ` (${scope})` : ''}`
    : `${count}${mode === 'HOUR' ? ` by hour of day (${scope})` : ''} · busiest ${peak.label}`

  return (
    <section className={cn(SURFACE, 'min-w-0 px-5 py-4', className)} aria-labelledby="activity-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="activity-title" className="text-sm font-medium">
            Escrow activity
          </h2>
          <p data-slot="activity-summary" className="text-xs text-muted-foreground tabular">
            {rows === null ? 'Reading the audit trail…' : summary}
          </p>
        </div>
        <Segmented
          label="Group events"
          options={[
            { id: 'DAY', label: 'By day' },
            { id: 'HOUR', label: 'By hour' },
          ]}
          value={mode}
          onChange={(next: Mode) => {
            setHover(null)
            setMode(next)
          }}
        />
      </div>

      <div className="mt-3 h-[160px] w-full">
        {rows === null ? (
          <Skeleton className="h-full rounded-xl" />
        ) : total === 0 ? (
          <div className="grid h-full place-items-center rounded-xl border border-dashed text-center text-sm text-muted-foreground">No events to chart.</div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={buckets} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%" onMouseLeave={() => setHover(null)}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} interval="equidistantPreserveStart" minTickGap={14} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} />
              <Tooltip content={<ActivityTooltip />} cursor={false} isAnimationActive={false} />
              <Bar dataKey="count" radius={[4, 4, 1, 1]} animationDuration={600} animationEasing="ease-out" onMouseEnter={(_, i) => setHover(i)} maxBarSize={28}>
                {buckets.map((b, i) => (
                  <Cell key={b.key} fill="var(--chart-1)" fillOpacity={hover === null || hover === i || !buckets[hover]?.count ? 0.9 : 0.4} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  )
}
