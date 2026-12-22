/*
 * One arbitration case: where it stands, what each side put on record, and the held money with the
 * one action this role has. The server takes a single written reason (from whoever raised the case)
 * and a release or refund decision, so nothing else is offered here.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Download, History } from 'lucide-react'
import { cn } from 'cn'
import { FileProof } from '@/components/file-proof'
import { Button } from '@/components/ui/button'
import { api, formatInrShort, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { displayName, formatBytes } from '@/lib/domain'
import type { Case } from '../cases'
import { Rupees, RULE, STROKE, SURFACE } from '../overview/parts'
import { stampLine } from '../payments/model'
import { useActions } from '../workspace/actions'
import { CTA, PRESS } from '../workspace/press'
import { CaseTimeline } from './CaseTimeline'

const STEPS = ['Raised', 'In arbitration', 'Resolved']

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
              ›
            </span>
          )}
          <span className="tabular">{i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  )
}

function Statements({ c, user }: { c: Case; user: SessionUser }) {
  const { contract, view } = c
  const raisedByClient = view.openedBy === contract.clientId
  const sides = [
    { role: 'Client', id: contract.clientId, name: contract.clientName, raised: raisedByClient },
    { role: 'Freelancer', id: contract.freelancerId, name: contract.freelancerName, raised: !raisedByClient },
  ]
  return (
    <div className="@container">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 @xl:grid-cols-2">
        {sides.map((s) => (
          <section key={s.role} aria-label={`${s.role} statement`} className={cn(SURFACE, 'flex min-w-0 flex-col p-5')}>
            <header className="flex items-baseline justify-between gap-3">
              <h3 className="min-w-0 truncate text-sm font-medium">{displayName(s.name)}</h3>
              <span className="shrink-0 text-xs text-muted-foreground">
                {s.role}
                {s.id === user.id && ' · you'}
              </span>
            </header>
            {s.raised ? (
              <>
                <p className="mt-1 text-xs text-muted-foreground tabular">
                  Raised <time dateTime={view.openedAt}>{stampLine(view.openedAt)}</time>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-pretty break-words whitespace-pre-line">{view.reason}</p>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground">No written statement. A case records the reason from the person who raised it.</p>
            )}
            {s.role === 'Freelancer' && <Evidence c={c} technical={user.role === 'ARBITRATOR'} />}
          </section>
        ))}
      </div>
    </div>
  )
}

function Evidence({ c, technical }: { c: Case; technical: boolean }) {
  const v = c.view
  if (!v.latestDeliverableId) return <p className="mt-3 text-sm text-muted-foreground">No work was delivered before the dispute.</p>
  return (
    <div className="mt-4">
      <a
        href={api.deliverables.downloadUrl(v.latestDeliverableId)}
        aria-label={`Download ${v.latestDeliverableName}`}
        className={cn(
          'flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2 transition-colors duration-150 outline-none hover:bg-slate-900/[0.03] focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/[0.04]',
          RULE,
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{v.latestDeliverableName}</span>
          <span className="block text-xs text-muted-foreground tabular">
            {formatBytes(v.latestDeliverableSizeBytes)}
            {v.latestDeliverableUploadedAt && ` · ${stampLine(v.latestDeliverableUploadedAt)}`}
          </span>
        </span>
        <Download className="size-4 shrink-0 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
      </a>
      <FileProof sha256={v.latestDeliverableSha256} technical={technical} className="mt-2 [&>p]:text-xs dark:[&>p]:text-emerald-300" />
    </div>
  )
}

export function CaseWorkspace({ c, cases, ledger, user, onResolve }: { c: Case; cases: Case[]; ledger: LedgerViewRow[]; user: SessionUser; onResolve: () => void }) {
  const { open } = useActions()
  const [timeline, setTimeline] = useState(false)
  const { contract, milestone, view } = c
  const resolved = view.status === 'RESOLVED'
  const released = view.resolution === 'RELEASE'
  const payee = displayName(released ? contract.freelancerName : contract.clientName)
  const arbitrates = !resolved && user.role === 'ARBITRATOR'

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Trail resolved={resolved} />
        <h2 className="editorial-serif text-[26px] leading-tight text-pretty break-words">{milestone.title}</h2>
      </div>

      <Statements c={c} user={user} />

      <section aria-label="Held escrow" className={SURFACE}>
        <div className="p-5">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <Rupees text={formatInrShort(milestone.amountPaise)} className="text-[34px] leading-tight" />
            <span className="text-sm text-muted-foreground">{resolved ? `${released ? 'released' : 'refunded'} to ${payee}` : 'stays locked'}</span>
          </p>
          {resolved ? (
            <>
              <p className="mt-1 text-[13px] text-muted-foreground tabular">
                Decided by {view.resolvedByName ? displayName(view.resolvedByName) : 'the arbitrator'}
                {view.resolvedAt && ` · ${stampLine(view.resolvedAt)}`}
              </p>
              {view.notes && <p className="mt-3 text-sm leading-relaxed text-pretty break-words">“{view.notes}”</p>}
            </>
          ) : (
            <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-pretty text-muted-foreground">
              {arbitrates ? 'Read the case, then release the money to the freelancer or refund the client. The decision is final.' : 'A neutral arbitrator will release it to the freelancer or refund the client.'}
            </p>
          )}
        </div>
        <div className={cn('flex flex-wrap items-center gap-2 border-t px-5 py-3', RULE)}>
          <Button asChild variant="ghost" className={cn(PRESS, '-ml-2.5 h-9 rounded-lg px-2.5')}>
            <Link to={`/contracts/${contract.id}`} state={{ contractId: contract.id, milestoneId: milestone.id }}>
              Open contract <ArrowRight strokeWidth={STROKE} aria-hidden />
            </Link>
          </Button>
          <Button variant="ghost" className={cn(PRESS, 'h-9 rounded-lg px-2.5 text-muted-foreground')} onClick={() => setTimeline(true)}>
            <History strokeWidth={STROKE} aria-hidden /> Case timeline
          </Button>
          {arbitrates && (
            <Button
              className={cn(CTA, PRESS, 'w-full sm:ml-auto sm:w-auto')}
              onClick={() => {
                onResolve()
                open({ kind: 'resolve', contract, milestone })
              }}
            >
              Resolve dispute
            </Button>
          )}
        </div>
      </section>

      <CaseTimeline c={c} cases={cases} ledger={ledger} open={timeline} onClose={() => setTimeline(false)} />
    </div>
  )
}
