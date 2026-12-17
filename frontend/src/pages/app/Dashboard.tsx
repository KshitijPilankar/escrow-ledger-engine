import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, BookOpenCheck, MessageCircle, Plus, RefreshCw, Scale } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInr, formatRelative, roleLabel, type SessionUser } from '@/lib/api'
import { greeting } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { CashflowCard, KpiCards } from './Insights'
import { useActions } from './workspace/actions'
import { ContractsWorkspace } from './workspace/ContractsWorkspace'

const todayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

function QuickPill({ children, onClick, to, disabled, title }: { children: React.ReactNode; onClick?: () => void; to?: string; disabled?: boolean; title?: string }) {
  const cls =
    'inline-flex h-9 items-center gap-2 rounded-full border bg-white px-4 text-sm font-semibold shadow-xs transition-all outline-none hover:-translate-y-px hover:border-primary/30 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4'
  if (to)
    return (
      <Link to={to} className={cls} title={title}>
        {children}
      </Link>
    )
  return (
    <button type="button" className={cls} onClick={onClick} disabled={disabled} title={title}>
      {children}
    </button>
  )
}

function DisputeQueue({ data }: { data: WorkspaceData }) {
  const { open } = useActions()
  const queue = data.disputes ?? []
  return (
    <section className="rounded-2xl border bg-white p-5 shadow-xs" aria-labelledby="queue-title">
      <div className="flex items-center gap-2">
        <Scale className="size-4 text-amber-600" aria-hidden />
        <h2 id="queue-title" className="text-base font-bold">
          Dispute queue
        </h2>
        <span className="rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-800">{queue.length}</span>
      </div>
      {queue.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No open disputes. When a client or freelancer raises one, it lands here.</p>
      ) : (
        <ul className="mt-4 divide-y">
          {queue.map((d) => {
            const contract = data.contracts.find((c) => c.id === d.contractId)
            const milestone = contract?.milestones.find((m) => m.id === d.milestoneId)
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {d.milestoneTitle} <span className="font-normal text-muted-foreground">· {d.contractTitle}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.clientName} vs {d.freelancerName} · raised by {d.openedByName} {formatRelative(d.openedAt)}
                  </p>
                  <p className="mt-1 line-clamp-1 text-xs text-foreground/80">“{d.reason}”</p>
                </div>
                <span className="font-heading font-bold tabular">{formatInr(d.amountPaise)}</span>
                {data.contracts.length > 0 && contract && milestone && (
                  <Button size="sm" className="h-8 bg-amber-400 text-amber-950 hover:bg-amber-300" onClick={() => open({ kind: 'resolve', contract, milestone })}>
                    Decide
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-10 w-72" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  )
}

export default function Dashboard() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, refreshing, error, lastUpdated, refresh } = useWorkspace()
  const { open } = useActions()
  const location = useLocation()
  const [selected, setSelected] = useState<number | null>(null)
  const [highlight, setHighlight] = useState<number | null>(null)

  // Cmd+K jumps arrive as router state: select the contract and spotlight the milestone.
  useEffect(() => {
    const st = location.state as { contractId?: number; milestoneId?: number } | null
    if (!st?.contractId) return
    setSelected(st.contractId)
    setHighlight(st.milestoneId ?? null)
    if (!st.milestoneId) document.getElementById('workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    const t = window.setTimeout(() => setHighlight(null), 2600)
    return () => window.clearTimeout(t)
  }, [location.state])

  if (loading && !data) return <DashboardSkeleton />

  const contracts = data?.contracts ?? []
  const current = contracts.find((c) => c.id === selected) ?? contracts[0] ?? null
  const canShare = (user.role === 'CLIENT' || user.role === 'FREELANCER') && !!current

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {todayFmt.format(new Date())} · {roleLabel(user.role)} workspace
          </p>
          <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
            {greeting()}, {user.fullName.split(' ')[0]}
          </h1>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {refreshing ? 'Refreshing…' : lastUpdated ? `Updated ${formatRelative(lastUpdated)}` : ''}
        </p>
      </motion.div>

      <div className="flex flex-wrap gap-2" role="toolbar" aria-label="Quick actions">
        {user.role === 'CLIENT' && (
          <QuickPill onClick={() => open({ kind: 'create-contract' })}>
            <Plus className="text-primary" aria-hidden /> New contract
          </QuickPill>
        )}
        {(user.role === 'CLIENT' || user.role === 'FREELANCER') && (
          <QuickPill onClick={() => current && open({ kind: 'share', contract: current })} disabled={!canShare} title={current ? `Share “${current.title}”` : 'Create a contract first'}>
            <MessageCircle className="text-emerald-600" aria-hidden /> Share WhatsApp invite
          </QuickPill>
        )}
        {user.role !== 'ARBITRATOR' && (
          <QuickPill to="/inspector">
            <BookOpenCheck className="text-primary" aria-hidden /> Ledger Inspector
          </QuickPill>
        )}
        <QuickPill onClick={() => void refresh()} disabled={refreshing}>
          <RefreshCw className={cn(refreshing && 'animate-spin')} aria-hidden /> Refresh
        </QuickPill>
      </div>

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
          {(user.role === 'ARBITRATOR' || (user.role === 'ADMIN' && (data.disputes?.length ?? 0) > 0)) && <DisputeQueue data={data} />}
          <CashflowCard user={user} data={data} />
        </>
      )}

      <section id="workspace" className="scroll-mt-6 space-y-4" aria-labelledby="workspace-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="workspace-title" className="text-lg font-bold">
              Contracts &amp; milestones
            </h2>
            <p className="text-sm text-muted-foreground">
              {contracts.length} contract{contracts.length === 1 ? '' : 's'} · {contracts.reduce((n, c) => n + c.milestones.length, 0)} milestones
            </p>
          </div>
          {user.role === 'CLIENT' && contracts.length > 0 && (
            <Button size="sm" className="h-8" onClick={() => open({ kind: 'create-contract' })}>
              <Plus aria-hidden /> New contract
            </Button>
          )}
        </div>
        <ContractsWorkspace
          contracts={contracts}
          user={user}
          selectedId={current?.id ?? null}
          onSelect={(id) => {
            setSelected(id)
            setHighlight(null)
          }}
          highlightMilestone={highlight}
          emptyAction={
            user.role === 'CLIENT' ? (
              <Button className="h-10" onClick={() => open({ kind: 'create-contract' })}>
                <Plus aria-hidden /> Create your first contract
              </Button>
            ) : undefined
          }
        />
      </section>
    </div>
  )
}
