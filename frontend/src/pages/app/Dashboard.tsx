import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowDownLeft, ArrowRight, ArrowUpRight, CheckCircle2, Scale, Undo2 } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, formatInr, formatRelative, roleLabel, type AuditViewRow, type SessionUser } from '@/lib/api'
import { greeting, greetingName, TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { ActivityChart } from './ActivityChart'
import { attentionItems, type AttentionItem } from './attention'
import { useCases, type Case } from './cases'
import { CashflowCard, KpiCards } from './Insights'
import { PageHeader } from './page-header'

const todayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

const TONE_DOT: Record<AttentionItem['tone'], string> = {
  primary: 'bg-primary',
  warning: 'bg-amber-500',
  success: 'bg-emerald-500',
  neutral: 'bg-muted-foreground/50',
}

function NeedsAction({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const navigate = useNavigate()
  const items = useMemo(() => attentionItems(user, data.contracts), [user, data.contracts])
  const shown = items.slice(0, 5)
  return (
    <section className="flex min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-xs" aria-labelledby="needs-title">
      <div className="flex items-center justify-between">
        <h2 id="needs-title" className="flex items-center gap-2 text-base font-medium">
          Needs your action
          {items.length > 0 && <span className="rounded-full bg-foreground px-2 text-xs text-background tabular">{items.length}</span>}
        </h2>
        <Link to="/contracts" className="text-xs text-muted-foreground hover:text-foreground">
          All contracts
        </Link>
      </div>
      {shown.length === 0 ? (
        <div className="grid flex-1 place-items-center py-10 text-center">
          <div>
            <CheckCircle2 className="mx-auto size-6 text-emerald-500" aria-hidden />
            <p className="mt-2 text-sm font-medium">You’re all caught up</p>
            <p className="text-xs text-muted-foreground">Nothing is waiting on you right now.</p>
          </div>
        </div>
      ) : (
        <ul className="mt-3 divide-y">
          {shown.map((it, i) => (
            <motion.li key={it.key} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <button
                type="button"
                onClick={() => navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })}
                className="group flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted/60"
              >
                <span className={cn('size-2 shrink-0 rounded-full', TONE_DOT[it.tone])} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{it.verb}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {it.milestone ? `${it.milestone.title} · ` : ''}
                    {it.contract.title}
                  </span>
                </span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{it.detail}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </button>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  )
}

interface ActivityRow {
  key: string
  icon: typeof ArrowDownLeft
  tone: string
  title: string
  sub: string
  amount: string
  when: string
}

function moneyActivity(data: WorkspaceData): ActivityRow[] {
  if (data.ledger) {
    return [...data.ledger]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
      .slice(0, 5)
      .map((r) => ({
        key: `tx-${r.transactionId}`,
        icon: r.type === 'FUND' ? ArrowDownLeft : r.type === 'RELEASE' ? ArrowUpRight : Undo2,
        tone: r.type === 'FUND' ? 'text-primary bg-accent' : r.type === 'RELEASE' ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50',
        title: TX_LABEL[r.type],
        sub: r.milestoneTitle,
        amount: formatInr(r.amountPaise),
        when: formatRelative(r.createdAt),
      }))
  }
  return []
}

/** The arbitrator's feed: disputes opened and decided, so a quiet queue never reads as "none ever". */
function disputeActivity(cases: Case[]): ActivityRow[] {
  return cases
    .flatMap(({ view: v, contract: c, milestone: m }) => {
      const sub = `${m.title} · ${c.title}`
      const amount = formatInr(m.amountPaise)
      const events = [{ at: v.openedAt, row: { key: `o-${v.id}`, icon: Scale, tone: 'text-amber-700 bg-amber-50', title: `Dispute opened by ${v.openedByName}`, sub, amount, when: formatRelative(v.openedAt) } }]
      if (v.status === 'RESOLVED' && v.resolvedAt) {
        const released = v.resolution === 'RELEASE'
        events.push({
          at: v.resolvedAt,
          row: {
            key: `r-${v.id}`,
            icon: released ? ArrowUpRight : Undo2,
            tone: released ? 'text-emerald-700 bg-emerald-50' : 'text-rose-700 bg-rose-50',
            title: released ? `Decided: released to ${c.freelancerName}` : `Decided: refunded to ${c.clientName}`,
            sub,
            amount,
            when: formatRelative(v.resolvedAt),
          },
        })
      }
      return events
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 5)
    .map((e) => e.row)
}

function RecentActivity({ data, version }: { data: WorkspaceData; version: Date | null }) {
  const viaLedger = !!data.ledger
  const { cases, error } = useCases(viaLedger ? undefined : data.contracts, version)
  const loading = !viaLedger && !cases && !error
  const rows = viaLedger ? moneyActivity(data) : disputeActivity(cases ?? [])
  return (
    <section className="min-w-0 rounded-2xl border bg-card p-5 shadow-xs" aria-labelledby="activity-title">
      <div className="flex items-center justify-between">
        <h2 id="activity-title" className="text-base font-medium">
          Recent activity
        </h2>
        <Link to={viaLedger ? '/payments' : '/disputes'} className="text-xs text-muted-foreground hover:text-foreground">
          {viaLedger ? 'All transactions' : 'Disputes centre'}
        </Link>
      </div>
      {loading ? (
        <div className="mt-4 space-y-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {viaLedger ? 'No money has moved yet.' : error ? 'We could not load past disputes. Open the Disputes centre to try again.' : 'No disputes have been opened.'}
        </p>
      ) : (
        <ul className="mt-3 divide-y">
          {rows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 py-3">
              <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', r.tone)}>
                <r.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{r.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{r.sub}</span>
              </span>
              <span className="text-right">
                <span className="block text-sm font-medium tabular">{r.amount}</span>
                <span className="block text-xs text-muted-foreground">{r.when}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function OverviewSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
    </div>
  )
}

/** Audit events for the compact activity bars; arbitrators have no audit access, so they skip it. */
function useAuditRows(enabled: boolean, signal: unknown) {
  const [rows, setRows] = useState<AuditViewRow[] | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    api.inspector
      .audit()
      .then((r) => alive && setRows(r))
      .catch(() => alive && setRows((prev) => prev ?? []))
    return () => {
      alive = false
    }
  }, [enabled, signal])
  return rows
}

export default function Dashboard() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, refreshing, error, lastUpdated, refresh } = useWorkspace()
  const showActivity = user.role !== 'ARBITRATOR'
  const audit = useAuditRows(showActivity, lastUpdated)

  if (loading && !data) return <OverviewSkeleton />

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${todayFmt.format(new Date())} · ${roleLabel(user.role)}`}
        title={`${greeting()}, ${greetingName(user.fullName, user.role)}`}
        aside={
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {refreshing ? 'Refreshing…' : lastUpdated ? `Updated ${formatRelative(lastUpdated)}` : ''}
          </p>
        }
      />

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" aria-hidden /> {error}
          <Button size="sm" variant="outline" className="ml-auto h-7" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      )}

      {data && (
        <>
          <KpiCards user={user} data={data} />
          <CashflowCard user={user} data={data} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
            <NeedsAction user={user} data={data} />
            <RecentActivity data={data} version={lastUpdated} />
          </div>
          {showActivity && <ActivityChart rows={audit} compact />}
        </>
      )}
    </div>
  )
}
