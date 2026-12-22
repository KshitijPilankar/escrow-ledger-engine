/*
 * Overview (/app/dashboard): header, then an 8:4 workspace with a full-width transaction log under it. The
 * left column reads balances → escrow chart → active contracts; the right rail (sticky on desktop) holds
 * what needs you and what the other side is doing.
 *
 * On phones the left column dissolves (`contents`) so the rail can sit straight after the balances:
 * what needs you should not be the last thing on a small screen.
 */
import { Skeleton } from '@/components/ui/skeleton'
import type { SessionUser } from '@/lib/api'
import { greeting, greetingName } from '@/lib/domain'
import type { WorkspaceData } from '@/lib/workspace'
import { ActionRail } from './ActionRail'
import { ActiveContractsCard } from './ActiveContractsCard'
import { BalanceHeader } from './BalanceHeader'
import { CashflowCard } from './CashflowCard'
import { isFirstRun, statusLine, useOverview } from './model'
import { ErrorBanner, QuietLink } from './parts'
import { RecentMovementsCard } from './RecentMovementsCard'

function Header({ user, data, actionCount }: { user: SessionUser; data: WorkspaceData | null; actionCount: number }) {
  const link = user.role === 'ARBITRATOR' ? { to: '/disputes', label: 'Disputes' } : { to: '/inspector', label: 'Ledger inspector' }
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        {/* Editorial pairing: roman greeting, italic first name, both Instrument Serif. */}
        <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">
          {greeting()}, <em className="italic">{greetingName(user.fullName, user.role)}</em>
        </h1>
        {data && <p className="mt-1.5 text-sm text-muted-foreground tabular">{statusLine(user, data, actionCount)}</p>}
      </div>
      <QuietLink to={link.to}>{link.label}</QuietLink>
    </header>
  )
}

function OverviewSkeleton() {
  return (
    <div className="mx-auto max-w-[1260px]" aria-busy>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
        <div className="space-y-3 lg:col-span-4">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      </div>
    </div>
  )
}

export default function OverviewFinal() {
  const { user, data, loading, error, lastUpdated, refresh, items } = useOverview()

  if (loading && !data) return <OverviewSkeleton />

  const firstRun = !!data && isFirstRun(user, data)
  const hasContracts = !!data && data.contracts.length > 0

  return (
    <div className="mx-auto max-w-[1260px]">
      <Header user={user} data={data} actionCount={items.length} />
      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}

      {data && (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="contents lg:col-span-8 lg:block lg:min-w-0 lg:space-y-6">
            <BalanceHeader user={user} data={data} className="order-1 lg:order-none" />
            <CashflowCard user={user} data={data} firstRun={firstRun} className="order-3 lg:order-none" />
            {hasContracts && <ActiveContractsCard user={user} data={data} items={items} className="order-4 lg:order-none" />}
          </div>
          <ActionRail user={user} data={data} items={items} className="order-2 min-w-0 lg:sticky lg:top-20 lg:order-none lg:col-span-4" />
        </div>
      )}
      {/* Full-width band under the split. Before any money moves the checklist says it all; an empty log would repeat it. */}
      {data && !firstRun && <RecentMovementsCard user={user} data={data} version={lastUpdated} className="mt-6" />}
    </div>
  )
}
