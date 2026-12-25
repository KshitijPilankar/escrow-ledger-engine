/*
 * ContractSummary: one contract's money in one card, reusing the Overview's locked pieces. Breakdown is the
 * segmented arc with its linked list and one status sentence; Activity graph is the prism chart fed with this
 * contract's milestones and ledger movements only. The arbitrator cannot read the ledger, so they get no graph.
 */
import { isEscrowRow } from '../overview/model'
import { useMemo, useState } from 'react'
import { cn } from 'cn'
import type { ContractDetail, SessionUser } from '@/lib/api'
import { useWorkspace } from '@/lib/workspace'
import { ContractArcGauge } from '../overview/ContractArcGauge'
import { EscrowPrismChart } from '../overview/EscrowPrismChart'
import { contractLine, liveMilestones } from '../overview/model'
import { RULE, Segmented, SURFACE } from '../overview/parts'
import { contractNote } from './milestone-view'

type View = 'breakdown' | 'activity'

const VIEWS: { id: View; label: string }[] = [
  { id: 'breakdown', label: 'Breakdown' },
  { id: 'activity', label: 'Activity graph' },
]

export function ContractSummary({ contract, user }: { contract: ContractDetail; user: SessionUser }) {
  const { data } = useWorkspace()
  const [view, setView] = useState<View>('breakdown')
  const ledger = data?.ledger ?? null
  const milestones = useMemo(() => liveMilestones(contract), [contract])
  const transactions = useMemo(() => (ledger ?? []).filter(isEscrowRow).filter((r) => r.contractId === contract.id), [ledger, contract.id])
  const line = contractLine(contract, user.role)
  const note = contractNote(contract, user)
  const showing: View = ledger ? view : 'breakdown'
  const [controls, setControls] = useState<HTMLDivElement | null>(null)

  const breakdown = (
    <ContractArcGauge
      slices={line.slices}
      caption={line.progress}
      split
      // The card is as tall as the chart view, so where there is width the arc and rows take more of it.
      className={ledger ? '@lg:[&>div:first-child]:[zoom:1.25] @lg:[&_[data-arc-row]]:py-2.5' : undefined}
      footer={
        <p className={cn('mt-3 border-t pt-3 text-[13px] leading-relaxed text-pretty text-muted-foreground', RULE)}>
          {note ? (
            <>
              <span className={cn(note.lead === 'Disputed' && 'text-amber-700 dark:text-amber-400')}>{note.lead}:</span> <span className="text-foreground">{note.title}</span> — {note.state}
            </>
          ) : (
            'Every milestone is settled.'
          )}
        </p>
      }
    />
  )
  // Both views share one grid cell, so the card keeps the taller view's height and nothing below it moves.
  // `invisible` also takes the hidden one out of the tab order and the accessibility tree.
  const layer = (id: View) => cn('col-start-1 row-start-1 min-w-0 transition-opacity duration-150 ease-out motion-reduce:transition-none', showing !== id && 'invisible opacity-0')

  return (
    <section className={cn(SURFACE, '@container p-5')} aria-labelledby="contract-money">
      {/* One row on wide cards: title, then the graph's own controls, then the view switch. Narrow cards drop
          the graph controls to a second line. The view switch never moves. */}
      <div className="mb-5 flex flex-wrap items-center gap-3 [&_[role=radio]]:px-2.5">
        <h3 id="contract-money" className="mr-auto text-[15px] font-medium">
          {showing === 'activity' ? 'Activity' : 'Contract value'}
        </h3>
        {showing === 'activity' && <div ref={setControls} className="order-last flex w-full items-center justify-end gap-2 @[37.5rem]:order-none @[37.5rem]:w-auto" />}
        {ledger && <Segmented label="Contract view" options={VIEWS} value={view} onChange={setView} />}
      </div>

      {ledger ? (
        <div className="grid">
          <div className={cn(layer('breakdown'), 'self-center')}>{breakdown}</div>
          <div className={layer('activity')}>
            <EscrowPrismChart scope="contract" role={user.role} milestones={milestones} transactions={transactions} title="Contract activity" hideTitle controlsSlot={showing === 'activity' ? controls : null} />
          </div>
        </div>
      ) : (
        breakdown
      )}
    </section>
  )
}
