/*
 * One arbitration case on a single card: the held money, where the case stands, what each side put on
 * record, the delivered file and the one action this role has. The server takes a single written reason
 * (from whoever raised the case) and a release or refund decision, so nothing else is offered here.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Download, History } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { api, formatInrShort, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { displayName, formatBytes } from '@/lib/domain'
import type { Case } from '../cases'
import { DIVIDE, Rupees, RULE, STROKE, SURFACE } from '../overview/parts'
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
    { role: 'Client', id: contract.clientId, name: displayName(contract.clientName), raised: raisedByClient },
    { role: 'Freelancer', id: contract.freelancerId, name: displayName(contract.freelancerName), raised: !raisedByClient },
  ]
  return (
    <div className={cn('@container border-t', RULE)}>
      <div className={cn('grid grid-cols-[minmax(0,1fr)] divide-y @xl:grid-cols-2 @xl:divide-x @xl:divide-y-0', DIVIDE)}>
        {sides.map((s) => (
          <section key={s.role} aria-label={`${s.role} statement`} className="min-w-0 p-5 sm:p-6">
            <h3 className="text-sm font-medium break-words">{s.name}</h3>
            <p className="mt-0.5 text-xs text-muted-foreground tabular">
              {s.role}
              {s.id === user.id && ' · you'}
              {s.raised && (
                <>
                  {' · raised '}
                  <time dateTime={view.openedAt}>{stampLine(view.openedAt)}</time>
                </>
              )}
            </p>
            {s.raised ? (
              <p className="mt-3 text-sm leading-relaxed text-pretty break-words whitespace-pre-line">{view.reason}</p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground">No written response from {s.name}.</p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

function Evidence({ c, technical }: { c: Case; technical: boolean }) {
  const v = c.view
  return (
    <section aria-label="Evidence" className={cn('border-t px-5 py-4 sm:px-6', RULE)}>
      {v.latestDeliverableId ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-all">{v.latestDeliverableName}</p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular">
                Uploaded by {displayName(c.contract.freelancerName)}
                {v.latestDeliverableSha256 && ' · Verified original'}
              </p>
              <p className="text-xs text-muted-foreground tabular">
                {formatBytes(v.latestDeliverableSizeBytes)}
                {v.latestDeliverableUploadedAt && ` · ${stampLine(v.latestDeliverableUploadedAt)}`}
              </p>
            </div>
            <Button asChild variant="outline" className={cn(PRESS, 'h-9 rounded-lg')}>
              <a href={api.deliverables.downloadUrl(v.latestDeliverableId)} aria-label={`Download ${v.latestDeliverableName}`}>
                <Download strokeWidth={STROKE} aria-hidden /> Download
              </a>
            </Button>
          </div>
          {technical && v.latestDeliverableSha256 && (
            <details className="mt-2 text-xs text-muted-foreground">
              <summary className="w-fit cursor-pointer rounded-md outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">File fingerprint (SHA-256)</summary>
              <p className="mt-1.5 font-mono leading-relaxed break-all select-all">{v.latestDeliverableSha256}</p>
            </details>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No work was delivered before the dispute.</p>
      )}
    </section>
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
  const amount = formatInrShort(milestone.amountPaise)

  return (
    <article className={cn(SURFACE, 'overflow-hidden')}>
      <header className="space-y-4 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="editorial-serif text-[26px] leading-tight text-pretty break-words">{milestone.title}</h2>
            <p className="mt-1 text-[13px] text-pretty break-words text-muted-foreground">
              {contract.title} · {displayName(contract.clientName)} vs {displayName(contract.freelancerName)}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <Rupees text={amount} className="text-[30px] leading-none" />
            <p className="mt-1 text-xs text-muted-foreground">{resolved ? (released ? 'Released' : 'Refunded') : 'Held in escrow'}</p>
          </div>
        </div>
        <Trail resolved={resolved} />
      </header>

      <Statements c={c} user={user} />
      <Evidence c={c} technical={user.role === 'ARBITRATOR'} />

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
          <p className="text-sm text-pretty text-muted-foreground tabular">
            {arbitrates ? `Release ${amount} to the freelancer or refund the client. The decision is final.` : `Waiting for a neutral arbitrator — ${amount} stays locked until resolved.`}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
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
              className={cn(CTA, PRESS, 'w-full rounded-lg sm:ml-auto sm:w-auto')}
              onClick={() => {
                onResolve()
                open({ kind: 'resolve', contract, milestone })
              }}
            >
              Resolve dispute
            </Button>
          )}
        </div>
      </footer>

      <CaseTimeline c={c} cases={cases} ledger={ledger} open={timeline} onClose={() => setTimeline(false)} />
    </article>
  )
}
