/*
 * Case timeline drawer: the money and the case on one milestone, oldest first, on a 1 px thread.
 * Built only from what the server already returns (ledger rows, the latest deliverable, dispute records).
 */
import { useRef } from 'react'
import { cn } from 'cn'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatInrShort, type LedgerViewRow } from '@/lib/api'
import { displayName } from '@/lib/domain'
import type { Case } from '../cases'
import { stampLine } from '../payments/model'

interface Event {
  at: string
  title: string
  detail?: string
}

function caseEvents(c: Case, cases: Case[], ledger: LedgerViewRow[]): Event[] {
  const { contract, milestone } = c
  const disputes = cases.filter((x) => x.milestone.id === milestone.id).map((x) => x.view)
  const amount = formatInrShort(milestone.amountPaise)
  const client = displayName(contract.clientName)
  const freelancer = displayName(contract.freelancerName)
  const events: Event[] = []

  for (const row of ledger) {
    if (row.milestoneId !== milestone.id) continue
    // A release or refund that came from a decision is told by the decision itself.
    if (row.type !== 'FUND' && disputes.some((d) => d.status === 'RESOLVED')) continue
    const title = row.type === 'FUND' ? `${amount} locked in escrow` : row.type === 'RELEASE' ? `${amount} released to ${freelancer}` : `${amount} refunded to ${client}`
    events.push({ at: row.createdAt, title })
  }
  // Every dispute on a milestone carries the same latest upload, so it is listed once.
  const file = c.view
  if (file.latestDeliverableUploadedAt) {
    events.push({ at: file.latestDeliverableUploadedAt, title: `${freelancer} delivered work`, detail: file.latestDeliverableName ?? undefined })
  }
  for (const d of disputes) {
    events.push({ at: d.openedAt, title: `${displayName(d.openedByName)} raised a dispute` })
    if (d.status === 'RESOLVED' && d.resolvedAt) {
      events.push({
        at: d.resolvedAt,
        title: d.resolution === 'RELEASE' ? `${amount} released to ${freelancer}` : `${amount} refunded to ${client}`,
        detail: `Decided by ${d.resolvedByName ? displayName(d.resolvedByName) : 'the arbitrator'}`,
      })
    }
  }
  return events.sort((a, b) => a.at.localeCompare(b.at))
}

export function CaseTimeline({ c, cases, ledger, open, onClose }: { c: Case; cases: Case[]; ledger: LedgerViewRow[]; open: boolean; onClose: () => void }) {
  // The drawer is opened by a plain button, not a SheetTrigger, so focus is handed back by hand.
  const opener = useRef<HTMLElement | null>(null)

  // Events recorded in the same minute share one time stamp.
  const groups: { stamp: string; events: Event[] }[] = []
  for (const event of caseEvents(c, cases, ledger)) {
    const stamp = stampLine(event.at)
    const last = groups.at(-1)
    if (last?.stamp === stamp) last.events.push(event)
    else groups.push({ stamp, events: [event] })
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        onOpenAutoFocus={() => (opener.current = document.activeElement as HTMLElement | null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener.current?.focus()
        }}
        className="w-full gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md dark:border-white/[0.08] dark:bg-[#101015]">
        <div className="border-b border-foreground/[0.07] px-6 py-5 pr-14">
          <SheetTitle className="font-serif text-2xl leading-tight font-normal">Case timeline</SheetTitle>
          <SheetDescription className="mt-1">
            {c.milestone.title} · {c.contract.title}
          </SheetDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <ol>
            {groups.map((g, i) => (
              <li key={g.stamp} className="relative pb-7 pl-6 last:pb-0">
                {i < groups.length - 1 && <span className="absolute top-2 -bottom-2 left-[3px] w-px bg-foreground/15" aria-hidden />}
                <span className={cn('absolute top-[5px] left-0 size-[7px] rounded-full', i === groups.length - 1 ? 'bg-foreground' : 'bg-zinc-400 dark:bg-zinc-600')} aria-hidden />
                <p className="text-xs text-muted-foreground tabular">{g.stamp}</p>
                {g.events.map((e, n) => (
                  <div key={n} className="mt-1.5">
                    <p className="text-sm font-medium text-pretty">{e.title}</p>
                    {e.detail && <p className="text-[13px] break-words text-muted-foreground">{e.detail}</p>}
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </div>
      </SheetContent>
    </Sheet>
  )
}
