/*
 * Case timeline drawer: the money and the case on one milestone, oldest first, on a 1 px thread, then a short summary.
 * Built only from what the server already returns (ledger rows, the latest deliverable, dispute records).
 */
import { useRef } from 'react'
import { cn } from 'cn'
import { FileText } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatInrShort, type LedgerViewRow } from '@/lib/api'
import { displayName } from '@/lib/domain'
import type { Case } from '../cases'
import { stampLine } from '../payments/model'
import { Rupees, RULE } from '../overview/parts'
import { canPreview } from './PreviewModal'

interface Event {
  at: string
  title: string
  detail?: string
  /** The detail is the delivered file, which can be opened. */
  file?: boolean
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
    events.push({ at: file.latestDeliverableUploadedAt, title: `${freelancer} delivered work`, detail: file.latestDeliverableName ?? file.deliverableUrl ?? undefined, file: canPreview(file.latestDeliverableName) })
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

function Thread() {
  return <span className="absolute top-[18px] -bottom-[3px] left-[3px] w-px bg-foreground/15" aria-hidden />
}

export function CaseTimeline({ c, cases, ledger, open, onClose, onPreview }: { c: Case; cases: Case[]; ledger: LedgerViewRow[]; open: boolean; onClose: () => void; onPreview: () => void }) {
  // The drawer is opened by a plain button, not a SheetTrigger, so focus is handed back by hand.
  const opener = useRef<HTMLElement | null>(null)
  const { contract, milestone, view } = c
  const events = caseEvents(c, cases, ledger)
  const waiting = view.status === 'OPEN'
  const stage = waiting ? 'In arbitration' : view.resolution === 'RELEASE' ? 'Released' : 'Refunded'
  const summary = [
    ['Contract', contract.title],
    ['Parties', `${displayName(contract.clientName)} & ${displayName(contract.freelancerName)}`],
    ['Current stage', stage],
  ]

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
          <SheetTitle className="font-sans text-lg font-semibold tracking-tight">Case timeline</SheetTitle>
          <SheetDescription className="mt-1">
            {milestone.title} · {contract.title}
          </SheetDescription>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-6">
          <ol>
            {events.map((e, i) => (
              <li key={`${e.at}-${e.title}`} className="relative pb-6 pl-6 last:pb-0">
                {(i < events.length - 1 || waiting) && <Thread />}
                <span className="absolute top-[7px] left-0 size-[7px] rounded-full bg-zinc-400 dark:bg-zinc-500" aria-hidden />
                <p className="text-sm font-medium text-pretty">{e.title}</p>
                <p className="mt-0.5 text-xs text-muted-foreground tabular">
                  <time dateTime={e.at}>{stampLine(e.at)}</time>
                </p>
                {e.detail &&
                  (e.file ? (
                    <button type="button" onClick={onPreview} className={cn('mt-2 flex max-w-full cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[13px] outline-none hover:bg-foreground/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60', RULE)}>
                      <FileText className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                      <span className="min-w-0 break-all">{e.detail}</span>
                    </button>
                  ) : (
                    <p className="mt-1 text-[13px] break-words text-muted-foreground">{e.detail}</p>
                  ))}
              </li>
            ))}
            {waiting && (
              <li aria-current="step" className="relative pl-6">
                <span className="absolute top-[5px] -left-px size-[9px] rounded-full border-2 border-amber-600 dark:border-amber-300" aria-hidden />
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">In arbitration</p>
                <p className="mt-0.5 text-xs text-muted-foreground">Waiting for arbitrator</p>
              </li>
            )}
          </ol>

          <section aria-label="Case summary" className={cn('mt-8 border-t pt-5', RULE)}>
            <h3 className="text-xs font-medium text-muted-foreground">Case summary</h3>
            <p className="mt-3 flex items-baseline justify-between gap-4">
              <span className="text-[13px] text-muted-foreground">{waiting ? 'Held amount' : 'Amount'}</span>
              <Rupees text={formatInrShort(milestone.amountPaise)} className="text-2xl leading-none" />
            </p>
            <dl className="mt-3 space-y-2 text-[13px]">
              {summary.map(([term, value]) => (
                <div key={term} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-muted-foreground">{term}</dt>
                  <dd className="min-w-0 text-right text-pretty">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </SheetContent>
    </Sheet>
  )
}
