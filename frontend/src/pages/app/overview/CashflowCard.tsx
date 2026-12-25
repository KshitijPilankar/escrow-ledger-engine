/*
 * CashflowCard → "Escrow & transactions": the account-wide EscrowPrismChart (every live milestone, every
 * ledger movement). No contract picker here; one contract's chart belongs on its contract page, which
 * passes that contract's milestones and movements to the same component with scope="contract".
 *
 * Before any money moves a client or freelancer sees the three-step checklist instead, never an empty chart.
 */
import { useMemo } from 'react'
import { cn } from 'cn'
import type { SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import { Quickstart } from '../Insights'
import { EscrowPrismChart } from './EscrowPrismChart'
import { liveMilestones, isEscrowRow } from './model'
import { SURFACE } from './parts'

/** Three steps to the first protected payment, in the slot the chart will take once money moves. */
function QuickstartCard({ user, data, className }: { user: SessionUser; data: WorkspaceData; className?: string }) {
  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden', className)} aria-labelledby="overview-quickstart">
      <div className="px-5 pt-5 pb-2">
        <h2 id="overview-quickstart" className="text-sm font-medium">
          {user.role === 'CLIENT' ? 'Start your first escrow contract' : 'Get your first escrow payout'}
        </h2>
      </div>
      <Quickstart user={user} contracts={data.contracts} />
    </section>
  )
}

export function CashflowCard({ user, data, firstRun, className }: { user: SessionUser; data: WorkspaceData; firstRun: boolean; className?: string }) {
  const milestones = useMemo(() => data.contracts.flatMap(liveMilestones), [data.contracts])
  if (firstRun) return <QuickstartCard user={user} data={data} className={className} />
  // The arbitrator never reads the ledger; the balance strip already says where disputed money stands.
  if (user.role === 'ARBITRATOR' || (milestones.length === 0 && !data.ledger?.length)) return null

  return (
    <section className={cn(SURFACE, 'min-w-0 px-4 pt-5 pb-5 sm:px-6 sm:pt-6', className)} aria-labelledby="overview-escrow">
      <EscrowPrismChart scope="overall" role={user.role} milestones={milestones} transactions={(data.ledger ?? []).filter(isEscrowRow)} headingId="overview-escrow" />
    </section>
  )
}
