/*
 * One journal entry in a right-hand drawer: reference, the two legs, their drift, then the facts.
 */
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowRight, Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { formatInrShort, type LedgerTxType } from '@/lib/api'
import { TX_LABEL } from '@/lib/domain'
import { Rupees, STROKE } from '../overview/parts'
import { stampLine, STATUS } from '../payments/model'
import { PRESS } from '../workspace/press'
import { legLabel, type Entry } from './model'

const HAIR = 'border-foreground/[0.08]'

export function StatusBadge({ type }: { type: LedgerTxType }) {
  return <span className={cn('inline-block rounded-full px-2.5 py-1 text-xs leading-4 font-medium', STATUS[type].tone)}>{STATUS[type].word}</span>
}

function CopyReference({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 1500)
    return () => window.clearTimeout(timer)
  }, [copied])
  const copy = () =>
    navigator.clipboard.writeText(value).then(
      () => setCopied(true),
      () => toast.error('Could not copy the reference'),
    )
  return (
    <Button variant="ghost" size="sm" className={cn(PRESS, 'h-7 min-w-20 justify-start gap-1.5 px-2 text-xs text-muted-foreground')} onClick={copy}>
      {copied ? <Check className="size-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden /> : <Copy className="size-3.5" strokeWidth={STROKE} aria-hidden />}
      <span role="status">{copied ? 'Copied' : 'Copy'}</span>
    </Button>
  )
}

function Leg({ side, account, amount }: { side: 'Debit' | 'Credit'; account: string; amount: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{side}</p>
        <p className="text-[13.5px] font-medium text-pretty break-words">{account}</p>
      </div>
      <p className="shrink-0 text-[14.5px] font-medium tabular">{amount}</p>
    </div>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[34%_minmax(0,1fr)] py-2.5 text-[13.5px]">
      <dt className="pr-3 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-pretty break-words">{children}</dd>
    </div>
  )
}

function Detail({ entry }: { entry: Entry }) {
  const amount = formatInrShort(entry.amountPaise)
  return (
    <div className="px-6 pt-6 pb-6 sm:px-8 sm:pt-8">
      <h2 className="text-lg font-semibold">Ledger entry</h2>
      {entry.reference && (
        <div className="mt-1 flex items-center gap-1">
          <span className="font-mono text-[13px] text-muted-foreground">{entry.reference}</span>
          <CopyReference value={entry.reference} />
        </div>
      )}

      <p className="mt-6 text-sm">{TX_LABEL[entry.type]}</p>
      <Rupees text={amount} className="mt-1 block text-[40px] leading-none" />
      <section aria-label="Double-entry breakdown" className={cn('mt-7 rounded-xl border', HAIR)}>
        <Leg side="Debit" account={legLabel(entry.debit)} amount={amount} />
        <div className={cn('relative border-t', HAIR)}>
          <ArrowDown className={cn('absolute top-1/2 right-1/2 size-6 translate-x-1/2 -translate-y-1/2 rounded-full border bg-white p-1 text-muted-foreground dark:bg-[#101015]', HAIR)} strokeWidth={STROKE} aria-hidden />
        </div>
        <Leg side="Credit" account={legLabel(entry.credit)} amount={amount} />
        <div className={cn('flex items-center justify-between gap-3 border-t px-4 py-2.5 text-xs', HAIR)}>
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
            <Check className="size-3.5" aria-hidden /> Balanced
          </span>
          <span className="text-muted-foreground tabular">Drift {formatInrShort(0)}</span>
        </div>
      </section>

      <dl className={cn('mt-6 divide-y divide-foreground/[0.07] border-y', HAIR)}>
        {entry.type === 'PAYOUT' ? (
          <Fact label="Destination">{entry.contract}</Fact>
        ) : (
          <>
            <Fact label="Milestone">{entry.milestone}</Fact>
            <Fact label="Contract">{entry.contract}</Fact>
          </>
        )}
        <Fact label="Recorded on">
          <span className="tabular">{stampLine(entry.createdAt)}</span>
        </Fact>
        <Fact label="Recorded by">{entry.actor}</Fact>
      </dl>

      <p className="mt-4 text-xs leading-relaxed text-pretty text-muted-foreground">Immutable append-only record.</p>
    </div>
  )
}

export function EntryDrawer({ entry, open, onClose, returnFocus }: { entry: Entry | null; open: boolean; onClose: () => void; returnFocus: RefObject<HTMLElement | null> }) {
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        className="w-full gap-0 outline-none data-[side=right]:w-full data-[side=right]:sm:max-w-md dark:border-white/[0.08] dark:bg-[#101015]"
        // Focus the panel itself, so no control wears a focus ring before the keyboard is used.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          returnFocus.current?.focus()
        }}
      >
        <SheetTitle className="sr-only">Ledger entry</SheetTitle>
        <SheetDescription className="sr-only">{entry ? `${TX_LABEL[entry.type]}: ${entry.milestone}` : ''}</SheetDescription>
        <div className="min-h-0 flex-1 overflow-y-auto">{entry && <Detail key={entry.id} entry={entry} />}</div>
        {entry && entry.type !== 'PAYOUT' && (
          <div className={cn('border-t px-6 py-4 sm:px-8', HAIR)}>
            <Button asChild variant="outline" className={cn(PRESS, 'h-10 w-full rounded-lg')}>
              <Link to="/contracts" state={{ contractId: entry.contractId ?? undefined, milestoneId: entry.milestoneId ?? undefined }}>
                Open contract <ArrowRight strokeWidth={STROKE} aria-hidden />
              </Link>
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
