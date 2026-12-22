/*
 * Receipt for one money movement, in a right-hand drawer: total, then hairline-ruled facts, then print.
 * Printing shows only the statement, on white (see "print-statement" in index.css).
 */
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Printer } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatWhenFull } from '@/lib/api'
import { formatBytes, receiptReference } from '@/lib/domain'
import type { WorkspaceData } from '@/lib/workspace'
import { Rupees } from '../overview/parts'
import { CTA, PRESS } from '../workspace/press'
import { amountText, milestoneIndex, STATUS, type TxRow } from './model'

const HEADING = { FUND: 'Funds locked in escrow', RELEASE: 'Paid to freelancer', REFUND: 'Refunded to client' } as const

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-4 py-2.5 text-[13.5px]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  )
}

function Statement({ row, data }: { row: TxRow; data: WorkspaceData }) {
  const [generated] = useState(() => new Date())
  const hit = milestoneIndex(data.contracts).get(row.milestoneId)
  const ledger = data.ledger ?? []
  const fund = ledger.find((r) => r.milestoneId === row.milestoneId && r.type === 'FUND') ?? null
  const settle = ledger.find((r) => r.milestoneId === row.milestoneId && r.type !== 'FUND') ?? null
  const { word, tone } = STATUS[row.type]
  const contract = hit?.contract
  const milestone = hit?.milestone
  // The same inputs as the receipt opened from Contracts, so a milestone has one reference everywhere.
  const reference = contract && milestone ? receiptReference([contract.title, milestone.seq, milestone.title, milestone.createdAt, milestone.amountPaise]) : null

  const settledBy =
    !contract || !settle
      ? null
      : settle.actorId === null
        ? 'Auto-release after the review window'
        : settle.actorId === contract.clientId
          ? `${contract.clientName}, ${settle.type === 'RELEASE' ? 'approval' : 'reclaim after the due date'}`
          : 'Arbitrator decision'

  return (
    <div className="print-statement px-6 pt-6 pb-4 sm:px-8 sm:pt-8">
      <p className="text-[13px] text-muted-foreground">Milestone Escrow receipt</p>
      <p className="mt-6 text-sm">{HEADING[row.type]}</p>
      <Rupees text={amountText(row)} className="mt-1 block text-[44px] leading-none" />
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={cn('rounded-full px-2.5 py-1 text-xs leading-4 font-medium', tone)}>{word}</span>
        <span className="text-[13px] text-muted-foreground tabular">{formatWhenFull(row.createdAt)}</span>
      </p>

      <dl className="mt-7 divide-y divide-foreground/[0.07] border-y border-foreground/[0.07]">
        {reference && (
          <Fact label="Reference">
            <span className="tabular">{reference}</span>
          </Fact>
        )}
        <Fact label="Milestone">{milestone ? `${milestone.seq}. ${row.milestone}` : row.milestone}</Fact>
        <Fact label="Contract">{row.contract}</Fact>
        {contract && (
          <>
            <Fact label="Client">{contract.clientName}</Fact>
            <Fact label="Freelancer">{contract.freelancerName}</Fact>
          </>
        )}
        <Fact label="Money moved">
          {row.from} to {row.to.toLowerCase()}
        </Fact>
        {fund && <Fact label="Locked on">{formatWhenFull(fund.createdAt)}</Fact>}
        {settle && <Fact label={settle.type === 'RELEASE' ? 'Released on' : 'Refunded on'}>{formatWhenFull(settle.createdAt)}</Fact>}
        {settledBy && <Fact label="Settled by">{settledBy}</Fact>}
        {milestone?.latestDeliverableName && (
          <Fact label="Deliverable">
            {milestone.latestDeliverableName} ({formatBytes(milestone.latestDeliverableSizeBytes)})
            {milestone.latestDeliverableSha256 && <span className="block text-xs text-muted-foreground">File verified at upload</span>}
          </Fact>
        )}
      </dl>

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">Payments are simulated. Amounts in Indian rupees. Generated {formatWhenFull(generated)}.</p>
    </div>
  )
}

export function ReceiptDrawer({ row, data, open, onClose }: { row: TxRow | null; data: WorkspaceData; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md dark:border-white/[0.08] dark:bg-[#101015]">
        <SheetTitle className="sr-only">Receipt</SheetTitle>
        <SheetDescription className="sr-only">{row ? `${STATUS[row.type].word}: ${row.milestone}` : ''}</SheetDescription>
        <div className="min-h-0 flex-1 overflow-y-auto">{row && <Statement key={row.id} row={row} data={data} />}</div>
        {row && (
          <div className="no-print flex items-center justify-between gap-3 border-t border-foreground/[0.07] px-6 py-4 sm:px-8">
            <Button asChild variant="ghost" className={cn(PRESS, '-ml-2.5 h-9 text-muted-foreground')}>
              <Link to="/contracts" state={{ contractId: data.contracts.find((c) => c.title === row.contract)?.id, milestoneId: row.milestoneId }}>
                Open contract
              </Link>
            </Button>
            <Button className={cn(CTA, PRESS)} onClick={() => window.print()}>
              <Printer aria-hidden /> Print or save PDF
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
