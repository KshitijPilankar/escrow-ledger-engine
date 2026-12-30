/*
 * One arbitration case on a single card: the held money, where the case stands, what each side put on
 * record, the delivered file and the one action this role has. The server takes a single written reason
 * (from whoever raised the case) and a release or refund decision, so nothing else is offered here.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Circle, Clock, Download, Eye, Lock } from 'lucide-react'
import { cn } from 'cn'
import { DeliveryProof } from '@/components/delivery-proof'
import { Button } from '@/components/ui/button'
import { api, formatInrShort, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { displayName, formatBytes } from '@/lib/domain'
import type { Case } from '../cases'
import { Rupees, RULE, STROKE, SURFACE } from '../overview/parts'
import { stampLine } from '../payments/model'
import { useActions } from '../workspace/actions'
import { CTA, PRESS } from '../workspace/press'
import { CaseTimeline } from './CaseTimeline'
import { canPreview, PreviewModal, type PreviewFile } from './PreviewModal'

const STEPS = ['Raised', 'In arbitration', 'Resolved']
const LABEL = 'text-xs font-medium text-slate-500 dark:text-zinc-400'
const HAIRLINE = 'h-9 rounded-lg'
const FILE_LINK = 'cursor-pointer rounded-sm text-left underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60'

function Trail({ resolved }: { resolved: boolean }) {
  const current = resolved ? 2 : 1
  return (
    <ol aria-label="Case progress" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
      {STEPS.map((step, i) => (
        <li
          key={step}
          aria-current={i === current ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2',
            i < current && 'text-foreground',
            i === current && cn('font-medium', resolved ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'),
            i > current && 'text-muted-foreground',
          )}
        >
          {i > 0 && (
            <span className="text-muted-foreground" aria-hidden>
              →
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="flex size-3.5 items-center justify-center" aria-hidden>
              {i < current || (resolved && i === current) ? (
                <Check className="size-3.5 text-emerald-700 dark:text-emerald-400" strokeWidth={2.25} />
              ) : (
                <Circle className={cn('size-2.5', i === current && 'fill-current')} strokeWidth={2.25} />
              )}
            </span>
            {(i < current || (resolved && i === current)) && <span className="sr-only">Completed:</span>}
            {step}
          </span>
        </li>
      ))}
    </ol>
  )
}

function Statements({ c }: { c: Case }) {
  const { contract, view } = c
  const raisedByClient = view.openedBy === contract.clientId
  const sides = [
    { role: 'Client', name: displayName(contract.clientName), raised: raisedByClient },
    { role: 'Freelancer', name: displayName(contract.freelancerName), raised: !raisedByClient },
  ]
  return (
    <div className={cn('border-t px-5 py-5 sm:px-6', RULE)}>
      <h3 className={LABEL}>Statements</h3>
      <div className="mt-3 grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-white/[0.06]">
        {sides.map((s) => (
          <section key={s.role} aria-label={`${s.role} statement`} className="min-w-0 py-4 first:pt-0 last:pb-0 md:py-0 md:first:pr-6 md:last:pl-6">
            <h4 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
              <span className="break-words">{s.name}</span>
              <span className="text-xs font-normal text-muted-foreground">{s.role}</span>
            </h4>
            <p className="mt-0.5 text-xs text-muted-foreground tabular">
              {s.raised ? (
                <>
                  Raised <time dateTime={view.openedAt}>{stampLine(view.openedAt)}</time>
                </>
              ) : view.status === 'RESOLVED' ? (
                'No response'
              ) : (
                'Pending response'
              )}
            </p>
            {s.raised ? (
              <p className="mt-3 text-sm leading-relaxed text-pretty break-words whitespace-pre-line">{view.reason}</p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground">
                {view.status === 'RESOLVED' ? 'No written response was submitted.' : 'No written response yet.'}
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

function Evidence({ c, technical, onPreview }: { c: Case; technical: boolean; onPreview: () => void }) {
  const v = c.view
  const previewable = canPreview(v.latestDeliverableName)
  return (
    <section aria-label="Evidence" className={cn('border-t px-5 py-5 sm:px-6', RULE)}>
      <h3 className={LABEL}>Evidence</h3>
      {v.latestDeliverableId ? (
        <>
          {v.latestDeliverableName ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <p className="text-sm font-medium break-all">
                  {previewable ? (
                    <button type="button" onClick={onPreview} className={FILE_LINK}>
                      {v.latestDeliverableName}
                    </button>
                ) : (
                  v.latestDeliverableName
                )}
              </p>
              <p className="mt-0.5 text-xs text-pretty text-muted-foreground tabular">
                Uploaded by {displayName(c.contract.freelancerName)}
                {v.latestDeliverableUploadedAt && ` · ${stampLine(v.latestDeliverableUploadedAt)}`}
                {` · ${formatBytes(v.latestDeliverableSizeBytes)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {previewable && (
                <Button variant="outline" className={cn(PRESS, HAIRLINE)} onClick={onPreview} aria-label={`Preview ${v.latestDeliverableName}`}>
                  <Eye strokeWidth={STROKE} aria-hidden /> Preview
                </Button>
              )}
              <Button asChild variant="outline" className={cn(PRESS, HAIRLINE)}>
                <a href={api.deliverables.downloadUrl(v.latestDeliverableId)} aria-label={`Download ${v.latestDeliverableName}`}>
                  <Download strokeWidth={STROKE} aria-hidden /> Download
                </a>
              </Button>
            </div>
          </div>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground tabular">
              Sent as a link by {displayName(c.contract.freelancerName)}
              {v.latestDeliverableUploadedAt && ` · ${stampLine(v.latestDeliverableUploadedAt)}`}
            </p>
          )}
          <DeliveryProof url={v.deliverableUrl} notes={v.submissionNotes} className="mt-3" />
          {technical && v.latestDeliverableSha256 && (
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="w-fit cursor-pointer rounded-md outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">File fingerprint (SHA-256)</summary>
              <p className="mt-1.5 font-mono leading-relaxed break-all select-all">{v.latestDeliverableSha256}</p>
            </details>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">No work was delivered before the dispute.</p>
      )}
    </section>
  )
}

export function CaseWorkspace({ c, cases, ledger, user, onResolve }: { c: Case; cases: Case[]; ledger: LedgerViewRow[]; user: SessionUser; onResolve: () => void }) {
  const { open } = useActions()
  const [timeline, setTimeline] = useState(false)
  const [preview, setPreview] = useState<PreviewFile | null>(null)
  const { contract, milestone, view } = c
  const resolved = view.status === 'RESOLVED'
  const released = view.resolution === 'RELEASE'
  const payee = displayName(released ? contract.freelancerName : contract.clientName)
  const arbitrates = !resolved && user.role === 'ARBITRATOR'
  const amount = formatInrShort(milestone.amountPaise)
  const showPreview = () => {
    if (view.latestDeliverableId && view.latestDeliverableName) setPreview({ id: view.latestDeliverableId, name: view.latestDeliverableName })
  }

  return (
    <article className={cn(SURFACE, 'overflow-hidden')}>
      <header className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl leading-snug font-semibold tracking-tight text-pretty break-words">{milestone.title}</h2>
            <p className="mt-1 text-[13px] text-pretty break-words text-muted-foreground">
              {contract.title} · {displayName(contract.clientName)} &amp; {displayName(contract.freelancerName)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <Rupees text={amount} className="text-[30px] leading-none" />
            <p className="mt-1 text-xs text-muted-foreground">{resolved ? (released ? 'Released' : 'Refunded') : 'Held in escrow'}</p>
          </div>
        </div>
        <Trail resolved={resolved} />
      </header>

      <Statements c={c} />
      <Evidence c={c} technical={user.role === 'ARBITRATOR'} onPreview={showPreview} />

      <footer className={cn('border-t px-5 py-4 sm:px-6', RULE)}>
        {resolved ? (
          <>
            <p className="text-sm text-pretty tabular">
              {released ? 'Released' : 'Refunded'} to {payee}. Decided by {view.resolvedByName ? displayName(view.resolvedByName) : 'the arbitrator'}
              {view.resolvedAt && ` · ${stampLine(view.resolvedAt)}`}
            </p>
            {view.notes && <p className="mt-2 text-sm leading-relaxed text-pretty break-words text-muted-foreground">“{view.notes}”</p>}
          </>
        ) : (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-600/20 bg-amber-500/[0.06] px-3.5 py-3 dark:border-amber-300/15 dark:bg-amber-300/[0.05]">
            <Lock className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" strokeWidth={STROKE} aria-hidden />
            <p className="text-sm text-pretty text-slate-600 tabular dark:text-zinc-400">
              {arbitrates ? (
                <>
                  <strong className="font-medium text-foreground">{amount} is locked.</strong> Release it to the freelancer or refund the client. The decision is final.
                </>
              ) : (
                <>
                  Waiting for a neutral arbitrator — <strong className="font-medium text-foreground">{amount} stays locked</strong> until resolved.
                </>
              )}
            </p>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" className={cn(PRESS, HAIRLINE)} onClick={() => setTimeline(true)}>
            <Clock strokeWidth={STROKE} aria-hidden /> Case timeline
          </Button>
          <div className={cn('flex flex-wrap items-center gap-2', arbitrates && 'w-full justify-end sm:w-auto')}>
            <Button asChild variant="outline" className={cn(PRESS, HAIRLINE)}>
              <Link to={`/contracts/${contract.id}`} state={{ contractId: contract.id, milestoneId: milestone.id }}>
                Open contract
              </Link>
            </Button>
            {arbitrates && (
              <Button
                className={cn(CTA, PRESS, 'rounded-lg')}
                onClick={() => {
                  onResolve()
                  open({ kind: 'resolve', contract, milestone })
                }}
              >
                Resolve dispute
              </Button>
            )}
          </div>
        </div>
      </footer>

      <CaseTimeline c={c} cases={cases} ledger={ledger} open={timeline} onClose={() => setTimeline(false)} onPreview={showPreview} />
      <PreviewModal file={preview} onClose={() => setPreview(null)} />
    </article>
  )
}
