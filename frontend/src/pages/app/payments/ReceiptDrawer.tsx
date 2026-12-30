/*
 * Receipt for one money movement, in a right-hand drawer: total, then hairline-ruled facts, then print.
 * Printing shows only the statement, on white (see "print-statement" in index.css).
 */
import { useEffect, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Link } from 'react-router-dom'
import { Printer, ReceiptText } from 'lucide-react'
import { cn } from 'cn'
import { BrandMark } from '@/components/brand'
import { CopyButton } from '@/components/motion/CopyButton'
import { ReceiptPrinter } from '@/components/motion/ReceiptPrinter'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatInrShort } from '@/lib/api'
import { formatBytes } from '@/lib/domain'
import { paymentsNote, usePaymentsConfig } from '@/lib/razorpay'
import { useSession } from '@/lib/session-context'
import type { WorkspaceData } from '@/lib/workspace'
import { Rupees } from '../overview/parts'
import { useSettings } from '../settings/model'
import { CTA, PRESS } from '../workspace/press'
import { amountText, milestoneIndex, stampLine, STATUS, type TxRow } from './model'

const HEADING = { FUND: 'Funds locked in escrow', RELEASE: 'Paid to freelancer', REFUND: 'Refunded to client', PAYOUT: 'Withdrawn from wallet' } as const
const FLOW = { FUND: 'Client payment → Escrow', RELEASE: 'Escrow → Freelancer', REFUND: 'Escrow → Client wallet', PAYOUT: 'Wallet → Bank or UPI' } as const

function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('print-fact grid grid-cols-[34%_minmax(0,1fr)] py-2.5 text-[13.5px]', className)}>
      <dt className="pr-3 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-pretty break-words">{children}</dd>
    </div>
  )
}

/** The reader's own tax details from Settings, on their copy of the receipt. */
function BillingDetails() {
  const { user } = useSession()
  const { settings } = useSettings(user?.id, user?.fullName)
  // An administrator reads other people's receipts, so theirs would be the wrong name to print.
  if (!user || user.role === 'ADMIN' || !settings?.persisted) return null
  const address = [settings.street, settings.city, settings.state, settings.pin].filter(Boolean).join(', ')
  if (!settings.billingName && !settings.pan && !settings.gstin && !address) return null
  return (
    <section aria-labelledby="receipt-billing" className="mt-6">
      <h3 id="receipt-billing" className="text-[12.5px] font-medium">
        Your billing details
      </h3>
      <dl className="mt-1.5 divide-y divide-foreground/[0.07] border-y border-foreground/[0.07]">
        {settings.billingName && <Fact label="Name">{settings.billingName}</Fact>}
        {settings.pan && <Fact label="PAN">{settings.pan}</Fact>}
        {settings.gstin && <Fact label="GSTIN">{settings.gstin}</Fact>}
        {address && <Fact label="Address">{address}</Fact>}
      </dl>
    </section>
  )
}

/** What the ledger holds for this movement: two equal legs that cannot be edited afterwards. */
function LedgerNote({ row }: { row: TxRow }) {
  const amount = formatInrShort(Math.abs(row.amountPaise))
  return (
    <section aria-label="Ledger verification" className="mt-6 rounded-xl border border-foreground/[0.09] text-[12.5px] print:hidden">
      <h3 className="border-b border-foreground/[0.07] px-4 py-2.5 font-medium">Ledger verification</h3>
      <div className="px-4 py-3">
        <p>Double-entry ledger · Balanced</p>
        <dl className="mt-2 space-y-1 text-muted-foreground tabular">
          {[
            ['Debit', row.from],
            ['Credit', row.to],
          ].map(([side, account]) => (
            <div key={side} className="flex justify-between gap-3">
              <dt>
                {side} · {account}
              </dt>
              <dd className="text-foreground">{amount}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2.5 leading-relaxed text-pretty text-muted-foreground">Immutable record: ledger entries are append-only and cannot be edited or deleted.</p>
      </div>
    </section>
  )
}

function Statement({ row, data }: { row: TxRow; data: WorkspaceData }) {
  const note = paymentsNote(usePaymentsConfig())
  const [printedAt, setPrintedAt] = useState(() => new Date())
  // Stamp the moment of printing, not of opening the drawer; flushed before the browser lays the page out.
  useEffect(() => {
    const onPrint = () => flushSync(() => setPrintedAt(new Date()))
    window.addEventListener('beforeprint', onPrint)
    return () => window.removeEventListener('beforeprint', onPrint)
  }, [])
  const payout = row.type === 'PAYOUT'
  const hit = milestoneIndex(data.contracts).get(row.milestoneId ?? -1)
  const ledger = data.ledger ?? []
  const settle = payout ? null : (ledger.find((r) => r.milestoneId === row.milestoneId && r.type !== 'FUND') ?? null)
  const { word, tone } = STATUS[row.type]
  const contract = hit?.contract
  const milestone = hit?.milestone
  const { reference } = row
  // "l-12" from the ledger, "w-12-7" from the wallet: the middle part is the ledger transaction.
  const entryId = Number(row.id.split('-')[1])
  const [printing, setPrinting] = useState(false)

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
      <p className="text-[13px] text-muted-foreground print:hidden">Milestone Escrow receipt</p>
      <div className="print-only hidden items-center justify-between gap-4 border-b border-foreground/20 pb-4 print:flex">
        <p className="flex items-center gap-2.5 text-sm font-medium tracking-[0.16em] uppercase">
          <BrandMark />
          Milestone Escrow
        </p>
        <p className="text-right text-xs text-muted-foreground">
          Payment receipt
          {reference && <span className="block font-medium tabular">{reference}</span>}
        </p>
      </div>
      <p className="mt-6 text-sm">{HEADING[row.type]}</p>
      <Rupees text={amountText(row)} className="mt-1 block text-[44px] leading-none" />
      <p className="mt-3">
        <span className={cn('inline-block rounded-full px-2.5 py-1 text-xs leading-4 font-medium', tone)}>{word}</span>
      </p>

      <dl className="mt-7 divide-y divide-foreground/[0.07] border-y border-foreground/[0.07]">
        {reference && (
          <Fact label="Reference" className="print:hidden">
            <span className="tabular">{reference}</span>
            <CopyButton value={reference} label="Copy reference" className="-my-1 ml-1.5" />
          </Fact>
        )}
        {payout ? (
          row.contract && <Fact label="Paid to">{row.contract}</Fact>
        ) : (
          <>
            <Fact label="Milestone">{row.milestone}</Fact>
            <Fact label="Contract">{row.contract}</Fact>
          </>
        )}
        {contract && (
          <>
            <Fact label="Client">{contract.clientName}</Fact>
            <Fact label="Freelancer">{contract.freelancerName}</Fact>
          </>
        )}
        <Fact label="Ledger entry" className="print:hidden">
          <span className="tabular">#{entryId}</span>
          <CopyButton value={String(entryId)} label="Copy ledger entry ID" className="-my-1 ml-1.5" />
        </Fact>
        <Fact label="Payment flow">{FLOW[row.type]}</Fact>
        <Fact label="Recorded on">
          <span className="tabular">{stampLine(row.createdAt)}</span>
        </Fact>
        {settledBy && <Fact label="Settled by">{settledBy}</Fact>}
        {milestone?.latestDeliverableName && (
          <Fact label="Deliverable">
            {milestone.latestDeliverableName} ({formatBytes(milestone.latestDeliverableSizeBytes)})
            {milestone.latestDeliverableSha256 && <span className="block text-xs text-muted-foreground">File verified at upload</span>}
          </Fact>
        )}
        {milestone?.deliverableUrl && (
          <Fact label="Delivery link">
            <span className="break-all">{milestone.deliverableUrl}</span>
          </Fact>
        )}
      </dl>

      <Button variant="outline" className={cn(PRESS, 'mt-5 h-11 w-full rounded-lg print:hidden')} onClick={() => setPrinting(true)}>
        <ReceiptText strokeWidth={1.5} aria-hidden /> View printable receipt
      </Button>
      <Dialog open={printing} onOpenChange={setPrinting}>
        <DialogContent className="no-print sm:max-w-sm">
          <DialogTitle>Escrow receipt</DialogTitle>
          <DialogDescription className="sr-only">{HEADING[row.type]}</DialogDescription>
          <div className="pb-4">
            <ReceiptPrinter kind={row.type} title={row.milestone} amountPaise={Math.abs(row.amountPaise)} entryId={entryId} at={row.createdAt} />
          </div>
        </DialogContent>
      </Dialog>

      <BillingDetails />

      <LedgerNote row={row} />

      <p className="mt-4 text-xs leading-relaxed text-muted-foreground print:mt-8">{note && `${note}. `}Amounts in Indian rupees.</p>
      <p className="print-only mt-1 hidden text-xs leading-relaxed text-muted-foreground print:block">
        Printed {stampLine(printedAt)}
      </p>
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
            {row.type !== 'PAYOUT' && (
            <Button asChild variant="outline" className={cn(PRESS, 'h-9 rounded-lg bg-transparent px-3')}>
              <Link to="/contracts" state={{ contractId: data.contracts.find((c) => c.title === row.contract)?.id, milestoneId: row.milestoneId ?? undefined }}>
                Open contract
              </Link>
            </Button>
            )}
            <Button className={cn(CTA, PRESS, 'ml-auto rounded-lg')} onClick={() => window.print()}>
              <Printer aria-hidden /> Print or save PDF
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
