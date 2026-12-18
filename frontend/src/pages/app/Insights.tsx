import { useMemo, useState } from 'react'
import { LayoutGroup, motion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, Landmark, Lock, Scale, Wallet } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { ChartTooltipCard, ChartTooltipRow } from '@/components/chart-tooltip'
import { formatInr, formatInrAxis, formatInrShort, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { escrowTotals, type WorkspaceData } from '@/lib/workspace'

/* ================================================================ KPI cards */

interface Kpi {
  label: string
  paise: number
  sub: string
  icon: typeof Wallet
  accent: string
}

function kpisFor(user: SessionUser, data: WorkspaceData): Kpi[] {
  const t = escrowTotals(data.contracts)
  const locked = t.locked + t.disputed
  const held = data.contracts.reduce((n, c) => n + c.milestones.filter((m) => ['FUNDED', 'SUBMITTED', 'DISPUTED'].includes(m.status)).length, 0)
  const lockedSub = `${held} milestone${held === 1 ? '' : 's'} held`
  const settled: Kpi = {
    label: 'Released / Refunded',
    paise: t.released,
    sub: `${formatInrShort(t.refunded)} refunded`,
    icon: ArrowUpRight,
    accent: 'text-emerald-600 bg-emerald-50 ring-emerald-100',
  }

  switch (user.role) {
    case 'CLIENT':
      return [
        { label: 'Wallet balance', paise: data.wallet?.balancePaise ?? 0, sub: 'Refunds land here', icon: Wallet, accent: 'text-primary bg-accent ring-primary/10' },
        { label: 'Locked in escrow', paise: locked, sub: lockedSub, icon: Lock, accent: 'text-sky-700 bg-sky-50 ring-sky-100' },
        { ...settled, label: 'Released to freelancers', sub: `${formatInrShort(t.refunded)} refunded to you` },
      ]
    case 'FREELANCER':
      return [
        { label: 'Wallet balance', paise: data.wallet?.balancePaise ?? 0, sub: 'Your earnings so far', icon: Wallet, accent: 'text-primary bg-accent ring-primary/10' },
        { label: 'Locked for you', paise: locked, sub: `${lockedSub} · safe in escrow`, icon: Lock, accent: 'text-sky-700 bg-sky-50 ring-sky-100' },
        { ...settled, label: 'Released to you', sub: `${formatInrShort(t.refunded)} refunded to clients` },
      ]
    case 'ARBITRATOR': {
      const queue = data.disputes ?? []
      return [
        {
          label: 'Under dispute',
          paise: queue.reduce((s, d) => s + d.amountPaise, 0),
          sub: `${queue.length} open case${queue.length === 1 ? '' : 's'} in your queue`,
          icon: Scale,
          accent: 'text-amber-700 bg-amber-50 ring-amber-100',
        },
        { label: 'Locked in escrow', paise: locked, sub: `${lockedSub} platform-wide`, icon: Lock, accent: 'text-sky-700 bg-sky-50 ring-sky-100' },
        settled,
      ]
    }
    case 'ADMIN': {
      const accounts = data.accounts ?? []
      const wallets = accounts.filter((a) => a.type === 'WALLET').reduce((s, a) => s + a.balancePaise, 0)
      const escrow = accounts.filter((a) => a.type === 'ESCROW').reduce((s, a) => s + a.balancePaise, 0)
      return [
        { label: 'All wallets', paise: wallets, sub: `${accounts.filter((a) => a.type === 'WALLET').length} member wallets`, icon: Wallet, accent: 'text-primary bg-accent ring-primary/10' },
        { label: 'Locked in escrow', paise: accounts.length ? escrow : locked, sub: lockedSub, icon: Landmark, accent: 'text-sky-700 bg-sky-50 ring-sky-100' },
        settled,
      ]
    }
  }
}

export function KpiCards({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const kpis = kpisFor(user, data)
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {kpis.map((k, i) => (
        <motion.div
          key={k.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.06 }}
          className="rounded-2xl border bg-card p-5 shadow-xs"
        >
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-muted-foreground">{k.label}</p>
            <span className={cn('grid size-8 place-items-center rounded-lg ring-1', k.accent)}>
              <k.icon className="size-4" aria-hidden />
            </span>
          </div>
          <AnimatedInr paise={k.paise} className="mt-3 block font-heading text-[1.75rem] leading-tight font-medium tracking-tight tabular" />
          <p className="mt-1 text-xs text-muted-foreground">{k.sub}</p>
        </motion.div>
      ))}
    </div>
  )
}

/* ================================================================ cashflow chart */

type Range = '7D' | '30D' | 'ALL'

interface Point {
  day: number
  label: string
  held: number
  moneyIn: number
  moneyOut: number
}

const dayLabel = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

function startOfDay(t: number): number {
  const d = new Date(t)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Daily buckets in the viewer's time zone; "held" is the running escrow balance from the first entry. */
function buildSeries(rows: LedgerViewRow[], range: Range, now = Date.now()): Point[] {
  const sorted = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const today = startOfDay(now)
  const first = sorted.length ? startOfDay(new Date(sorted[0].createdAt).getTime()) : today
  const span = range === '7D' ? 7 : range === '30D' ? 30 : Math.max(2, Math.round((today - first) / 86_400_000) + 1)
  const start = today - (span - 1) * 86_400_000

  const buckets = new Map<number, { moneyIn: number; moneyOut: number }>()
  let held = 0
  for (const r of sorted) {
    const t = new Date(r.createdAt).getTime()
    const signed = r.type === 'FUND' ? r.amountPaise : -r.amountPaise
    if (t < start) {
      held += signed
      continue
    }
    const day = startOfDay(t)
    const b = buckets.get(day) ?? { moneyIn: 0, moneyOut: 0 }
    if (r.type === 'FUND') b.moneyIn += r.amountPaise
    else b.moneyOut += r.amountPaise
    buckets.set(day, b)
  }

  const out: Point[] = []
  for (let i = 0; i < span; i++) {
    // Step by calendar day, not 24 h, so DST-free zones and others both land on midnight.
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    const day = d.getTime()
    const b = buckets.get(day) ?? { moneyIn: 0, moneyOut: 0 }
    held += b.moneyIn - b.moneyOut
    out.push({ day, label: dayLabel.format(d), held, moneyIn: b.moneyIn, moneyOut: b.moneyOut })
  }
  return out
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <ChartTooltipCard title={dayLabel.format(new Date(p.day))}>
      <ChartTooltipRow label="Held in escrow" value={formatInr(p.held)} swatch={<span className="size-2 rounded-full bg-[#818cf8]" />} />
      <ChartTooltipRow label="Money in" value={formatInr(p.moneyIn)} swatch={<ArrowDownLeft className="size-3 text-sky-300" />} />
      <ChartTooltipRow label="Money out" value={formatInr(p.moneyOut)} swatch={<ArrowUpRight className="size-3 text-emerald-300" />} />
    </ChartTooltipCard>
  )
}

const BREAKDOWN = [
  { key: 'pending', label: 'Awaiting funds', color: 'bg-slate-300' },
  { key: 'locked', label: 'Locked', color: 'bg-primary' },
  { key: 'disputed', label: 'Disputed', color: 'bg-amber-400' },
  { key: 'released', label: 'Released', color: 'bg-emerald-500' },
  { key: 'refunded', label: 'Refunded', color: 'bg-rose-400' },
] as const

function EscrowBreakdown({ data }: { data: WorkspaceData }) {
  const t = escrowTotals(data.contracts)
  const total = t.total
  return (
    <div className="mt-5 border-t pt-4">
      <div className="flex items-baseline justify-between">
        <p className="text-sm font-semibold">Escrow status</p>
        <p className="text-xs text-muted-foreground tabular">{formatInr(total)} across all milestones</p>
      </div>
      <div className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label="Share of milestone value by status">
        {total > 0 &&
          BREAKDOWN.map((b) => {
            const v = t[b.key]
            if (!v) return null
            return (
              <motion.span
                key={b.key}
                className={cn('h-full first:rounded-l-full last:rounded-r-full', b.color)}
                initial={{ width: 0 }}
                animate={{ width: `${(v / total) * 100}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                title={`${b.label}: ${formatInr(v)}`}
              />
            )
          })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs">
        {BREAKDOWN.map((b) => (
          <li key={b.key} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', b.color)} aria-hidden />
            <span className="text-muted-foreground">{b.label}</span>
            <span className="font-semibold tabular">{formatInrShort(t[b.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CashflowCard({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const [range, setRange] = useState<Range>('30D')
  const rows = data.ledger
  const series = useMemo(() => (rows ? buildSeries(rows, range) : []), [rows, range])
  const totalIn = series.reduce((s, p) => s + p.moneyIn, 0)
  const totalOut = series.reduce((s, p) => s + p.moneyOut, 0)
  const current = series.at(-1)?.held ?? 0

  return (
    <section className="rounded-2xl border bg-card p-5 shadow-xs" aria-labelledby="cashflow-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="cashflow-title" className="text-base font-medium">
            Cashflow &amp; escrow
          </h2>
          <p className="text-xs text-muted-foreground">{user.role === 'ADMIN' ? 'Every ledger movement on the platform' : 'Ledger movements on your contracts'}</p>
        </div>
        <LayoutGroup id="cashflow-range">
        <div className="inline-grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Time range">
          {(['7D', '30D', 'ALL'] as const).map((r) => (
            <button
              key={r}
              role="radio"
              aria-checked={range === r}
              onClick={() => setRange(r)}
              className={cn(
                'relative rounded-md px-3 py-1 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                range === r ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {range === r && <motion.span layoutId="range-pill" transition={GLIDE} className="absolute inset-0 rounded-md bg-card shadow-sm ring-1 ring-border dark:bg-white/10" />}
              <span className="relative">{r === 'ALL' ? 'All' : r}</span>
            </button>
          ))}
        </div>
        </LayoutGroup>
      </div>

      {rows === null ? (
        <div className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Cashflow belongs to the people whose money it is, so arbitrators don’t see the ledger. Your decision queue is in Disputes.
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            <div>
              <p className="text-xs text-muted-foreground">Held in escrow now</p>
              <AnimatedInr paise={current} className="font-heading text-2xl font-medium tabular" />
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <ArrowDownLeft className="size-3.5 text-sky-600" aria-hidden /> Money in
              </p>
              <p className="font-heading text-lg font-medium text-sky-700 tabular">+{formatInr(totalIn)}</p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <ArrowUpRight className="size-3.5 text-emerald-600" aria-hidden /> Money out
              </p>
              <p className="font-heading text-lg font-medium text-emerald-700 tabular">−{formatInr(totalOut)}</p>
            </div>
          </div>
          <div className="mt-4 h-56 w-full">
            {rows.length === 0 ? (
              <div className="grid h-full place-items-center rounded-xl border border-dashed text-sm text-muted-foreground">No money has moved yet. Lock a milestone to see it here.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="heldFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.34} />
                      <stop offset="55%" stopColor="var(--chart-1)" stopOpacity={0.1} />
                      <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="outFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--success)" stopOpacity={0.2} />
                      <stop offset="100%" stopColor="var(--success)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} minTickGap={28} tickMargin={8} />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickCount={4}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                    tickFormatter={(v: number) => formatInrAxis(v)}
                  />
                  <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--chart-1)', strokeOpacity: 0.45, strokeDasharray: '3 4' }} isAnimationActive={false} />
                  <Area type="monotone" dataKey="moneyOut" stroke="var(--success)" strokeWidth={1.5} strokeOpacity={0.8} fill="url(#outFill)" isAnimationActive animationDuration={700} />
                  <Area
                    type="monotone"
                    dataKey="held"
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    fill="url(#heldFill)"
                    activeDot={{ r: 4.5, strokeWidth: 2, stroke: 'var(--card)', fill: 'var(--chart-1)' }}
                    isAnimationActive
                    animationDuration={700}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </>
      )}
      <EscrowBreakdown data={data} />
    </section>
  )
}
