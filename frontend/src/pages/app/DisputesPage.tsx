/*
 * Disputes (/app/disputes and /app/disputes/:id): editorial header, a sticky list of cases, and the
 * arbitration workspace for the chosen one. The id in the address is the dispute's.
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Scale } from 'lucide-react'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInrShort, type SessionUser } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { CTA, PRESS } from './workspace/press'
import { useCases, type Case } from './cases'
import { CaseWorkspace } from './disputes/CaseWorkspace'
import { DIVIDE, ErrorBanner, Rupees, ROW, Segmented, SURFACE } from './overview/parts'

type Tab = 'OPEN' | 'RESOLVED'

function RailRow({ c, active, onSelect }: { c: Case; active: boolean; onSelect: () => void }) {
  const resolved = c.view.status === 'RESOLVED'
  const status = !resolved ? 'In arbitration' : c.view.resolution === 'RELEASE' ? 'Released' : 'Refunded'
  return (
    <motion.li layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.18, ease: 'easeOut' }}>
      <button type="button" onClick={onSelect} aria-current={active || undefined} className={cn(ROW, 'relative block w-full cursor-pointer px-4 py-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset', active && 'bg-slate-900/[0.04] hover:bg-slate-900/[0.04] dark:bg-white/[0.05] dark:hover:bg-white/[0.05]')}>
        {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-amber-500" aria-hidden />}
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-[14px] leading-snug font-medium text-pretty break-words">{c.milestone.title}</span>
          <Rupees text={formatInrShort(c.milestone.amountPaise)} className="shrink-0 text-[16px] leading-none font-medium" />
        </span>
        <span className="mt-1 flex items-baseline justify-between gap-4 text-[13px]">
          <span className="min-w-0 truncate text-muted-foreground" title={c.contract.title}>
            {c.contract.title}
          </span>
          <span className={cn('shrink-0', resolved ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-300')}>{status}</span>
        </span>
      </button>
    </motion.li>
  )
}

export default function DisputesPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, error: workspaceError, refresh, lastUpdated } = useWorkspace()
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { cases, error } = useCases(data?.contracts, lastUpdated)
  const [picked, setPicked] = useState<Tab | null>(null)
  const workspace = useRef<HTMLDivElement>(null)
  const jumped = useRef(false)

  // Arrivals from the overview or Cmd+K name a milestone; open its latest case.
  const wantedMilestone = (location.state as { milestoneId?: number } | null)?.milestoneId
  useEffect(() => {
    if (id !== undefined || !wantedMilestone || !cases) return
    const hit = cases.find((c) => c.milestone.id === wantedMilestone)
    if (hit) navigate(`/disputes/${hit.view.id}`, { replace: true })
  }, [id, wantedMilestone, cases, navigate])

  // On a phone the workspace sits under the list, so bring it into view after a tap.
  useEffect(() => {
    if (!jumped.current) return
    jumped.current = false
    if (window.matchMedia('(max-width: 1023px)').matches) workspace.current?.scrollIntoView({ block: 'start' })
  }, [id])

  const all = cases ?? []
  const open = all.filter((c) => c.view.status === 'OPEN')
  const resolved = all.filter((c) => c.view.status === 'RESOLVED')
  const linked = id === undefined ? undefined : all.find((c) => c.view.id === Number(id))
  const tab: Tab = picked ?? linked?.view.status ?? (open.length ? 'OPEN' : 'RESOLVED')
  const list = tab === 'OPEN' ? open : resolved
  const current = linked ?? list[0] ?? null
  const missing = !!cases && id !== undefined && !linked
  const heldPaise = open.reduce((s, c) => s + c.milestone.amountPaise, 0)

  const summary = open.length
    ? `${open.length} open · ${formatInrShort(heldPaise)} held in escrow`
    : resolved.length
      ? `Nothing open · ${resolved.length} resolved`
      : 'Nothing is held for arbitration.'

  if ((loading && !data) || (data && !cases && !error)) {
    return (
      <div className="space-y-6" aria-busy>
        <div className="space-y-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-12">
          <Skeleton className="h-32 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-96 rounded-2xl lg:col-span-8" />
        </div>
      </div>
    )
  }

  const failure = error || workspaceError

  return (
    <div data-page="disputes" className="space-y-6">
      <header data-tour="page-header" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">Disputes</h1>
          {cases && <p className="mt-1.5 text-sm text-muted-foreground tabular">{summary}</p>}
        </div>
        {open.length > 0 && resolved.length > 0 && (
          <Segmented
            label="Dispute status"
            options={[
              { id: 'OPEN', label: 'Open' },
              { id: 'RESOLVED', label: 'Resolved' },
            ]}
            value={tab}
            onChange={(next) => {
              // Re-choosing the current tab must not touch the address, the scroll or the workspace.
              if (next === tab) return
              setPicked(next)
              navigate('/disputes')
            }}
          />
        )}
      </header>

      {failure && <ErrorBanner error={failure} onRetry={() => void refresh()} />}
      {missing && <p className="text-sm text-muted-foreground">That case is not available to you. Showing the latest one instead.</p>}

      {cases && all.length === 0 && (
        <EmptyState
          className="py-20"
          icon={Scale}
          title="No open disputes"
          line={user.role === 'ARBITRATOR' ? 'A dispute raised by a client or freelancer arrives here for your decision.' : 'Raise one from a milestone; the money stays locked until an arbitrator decides.'}
          action={
            <Button asChild className={cn(CTA, PRESS)}>
              <Link to="/contracts">View contracts</Link>
            </Button>
          }
        />
      )}

      {current && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-12">
          <nav aria-label="Cases" className="lg:sticky lg:top-20 lg:col-span-4 lg:max-h-[calc(100svh-6rem)] lg:self-start lg:overflow-y-auto">
            <ul className={cn(SURFACE, 'divide-y overflow-hidden', DIVIDE)}>
              <AnimatePresence initial={false} mode="popLayout">
              {list.map((c) => (
                <RailRow
                  key={c.view.id}
                  c={c}
                  active={c.view.id === current.view.id}
                  onSelect={() => {
                    // The open case stays as it is; a phone only needs to scroll down to it.
                    if (c.view.id === current.view.id) {
                      if (window.matchMedia('(max-width: 1023px)').matches) workspace.current?.scrollIntoView({ block: 'start' })
                      return
                    }
                    jumped.current = true
                    setPicked(null)
                    navigate(`/disputes/${c.view.id}`)
                  }}
                />
              ))}
              </AnimatePresence>
            </ul>
          </nav>
          <div ref={workspace} className="min-w-0 scroll-mt-20 lg:col-span-8">
            <CaseWorkspace
              key={current.view.id}
              c={current}
              cases={all}
              ledger={data?.ledger ?? []}
              user={user}
              // Pin the case first, so it stays on screen after the decision moves it to Resolved.
              onResolve={() => {
                setPicked(null)
                navigate(`/disputes/${current.view.id}`, { replace: true })
              }}
            />
          </div>
        </div>
      )}
    </div>
  )
}
