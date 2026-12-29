/*
 * Contracts (/app/contracts, /app/contracts/:id): editorial header with status tabs, then list + detail.
 * The open contract lives in the URL. Jumps from Cmd+K, the Overview or Disputes arrive on /contracts as
 * router state ({ contractId, milestoneId }) and open the same way.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { FileText, Plus } from 'lucide-react'
import { cn } from 'cn'
import { EmptyState } from '@/components/empty-state'
import { OdometerAmount } from '@/components/motion/OdometerAmount'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { type ContractStatus, type SessionUser } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { plural } from './overview/model'
import { ErrorBanner, Segmented } from './overview/parts'
import { CTA, PRESS } from './workspace/press'
import { useActions } from './workspace/actions'
import { ContractsWorkspace, contractTotal } from './workspace/ContractsWorkspace'

type Tab = 'ALL' | ContractStatus

const TABS: { id: Tab; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'ACTIVE', label: 'Active' },
  { id: 'DRAFT', label: 'Draft' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
]

const EMPTY: Record<SessionUser['role'], string> = {
  CLIENT: 'Name the project, invite your freelancer by email and split the work into milestones.',
  FREELANCER: 'When a client invites you by email, the contract appears here for you to accept.',
  ARBITRATOR: 'Contracts appear here as clients create them.',
  ADMIN: 'Contracts appear here as clients create them.',
}

export default function ContractsPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, error, refresh } = useWorkspace()
  const { open } = useActions()
  const location = useLocation()
  const navigate = useNavigate()
  const { id } = useParams()
  const [picked, setPicked] = useState<Tab>('ALL')
  const [pulse, setPulse] = useState(false)

  const jump = location.state as { contractId?: number; milestoneId?: number } | null
  const linked = jump?.milestoneId ?? null
  const wanted = id ? Number(id) : (jump?.contractId ?? null)

  useEffect(() => {
    if (!jump?.contractId) return
    setPicked('ALL')
    if (!jump.milestoneId) return
    setPulse(true)
    const t = window.setTimeout(() => setPulse(false), 2600)
    return () => window.clearTimeout(t)
  }, [jump])

  const contracts = useMemo(() => data?.contracts ?? [], [data])
  const tabs = TABS.filter((t) => t.id === 'ALL' || contracts.some((c) => c.status === t.id))
  // The last draft can be accepted while its tab is open: fall back to All instead of an empty page.
  const tab = tabs.some((t) => t.id === picked) ? picked : 'ALL'
  const visible = tab === 'ALL' ? contracts : contracts.filter((c) => c.status === tab)
  const current = visible.find((c) => c.id === wanted) ?? visible[0] ?? null
  const missing = !!data && id !== undefined && !contracts.some((c) => c.id === wanted)

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy>
        <div className="space-y-2">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-4 w-40" />
        </div>
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-56 rounded-2xl lg:col-span-4" />
          <Skeleton className="h-96 rounded-2xl lg:col-span-8" />
        </div>
      </div>
    )
  }

  const active = contracts.filter((c) => c.status === 'ACTIVE').length
  const total = contracts.reduce((s, c) => s + contractTotal(c), 0)

  return (
    <div>
      <header data-tour="page-header" className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">Contracts</h1>
          {contracts.length > 0 && (
            <p className="mt-1.5 text-sm text-muted-foreground tabular">
              {active ? `${active} active` : plural(contracts.length, 'contract')} · <OdometerAmount paise={total} short /> total
            </p>
          )}
        </div>
        {/* One status among all contracts leaves nothing to filter. */}
        {tabs.length > 2 && (
          <div className="no-scrollbar max-w-full overflow-x-auto">
            <Segmented
              label="Filter by status"
              options={tabs}
              value={tab}
              onChange={(next) => {
                setPicked(next)
                // Keep the open contract only if the new tab still lists it.
                if (next !== 'ALL' && current?.status !== next) navigate('/contracts', { replace: true })
              }}
            />
          </div>
        )}
      </header>

      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}
      {missing && contracts.length > 0 && (
        <p role="status" className="mb-5 text-sm text-muted-foreground">
          That contract isn’t in your workspace. Showing the ones you can open.
        </p>
      )}

      {current ? (
        <ContractsWorkspace
          contracts={visible}
          user={user}
          selected={current}
          onSelect={(next) => navigate(`/contracts/${next}`)}
          linked={linked}
          pulse={pulse}
          showList={contracts.length > 1}
        />
      ) : (
        data && (
          <EmptyState
            className="py-20 sm:py-28"
            icon={FileText}
            title="No contracts yet"
            line={EMPTY[user.role]}
            action={
              user.role === 'CLIENT' ? (
                <Button className={cn(CTA, PRESS)} onClick={() => open({ kind: 'create-contract' })}>
                  <Plus aria-hidden /> New contract
                </Button>
              ) : (
                <Button asChild className={cn(CTA, PRESS)}>
                  <Link to="/dashboard">Back to overview</Link>
                </Button>
              )
            }
          />
        )
      )}
    </div>
  )
}
