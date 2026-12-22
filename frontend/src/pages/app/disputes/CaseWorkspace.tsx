/*
 * One arbitration case on a single card: the held money, where the case stands, what each side put on
 * record, the delivered file and the one action this role has. The server takes a single written reason
 * (from whoever raised the case) and a release or refund decision, so nothing else is offered here.
 */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock, Download, Eye } from 'lucide-react'
import { cn } from 'cn'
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
const LABEL = 'text-xs font-medium text-slate-500 dark:text-zinc-400'
const HAIRLINE = 'h-9 rounded-lg'

/**
 * Types a new tab may render. A blob: URL runs with this app's origin, so an uploaded HTML or SVG file
 * must never keep its own type: anything not listed here is download only, and text shows as plain text.
 */
const PREVIEW_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: 'text/plain;charset=utf-8',
  csv: 'text/plain;charset=utf-8',
  md: 'text/plain;charset=utf-8',
  json: 'text/plain;charset=utf-8',
}

const previewType = (name: string | null) => PREVIEW_TYPES[name?.split('.').pop()?.toLowerCase() ?? '']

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
          <span className="flex items-center gap-1.5">
            {i < current || (resolved && i === current) ? (
              <>
                <Check className="size-3.5 text-emerald-700 dark:text-emerald-400" strokeWidth={2.25} aria-hidden />
                <span className="sr-only">Completed:</span>
              </>
            ) : (
              <span className="tabular">{i + 1}</span>
            )}
            {step}
          </span>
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
    <div className={cn('border-t px-5 py-5 sm:px-6', RULE)}>
      <h3 className={LABEL}>Statements</h3>
      <div className="mt-3 grid grid-cols-1 divide-y divide-slate-200/80 md:grid-cols-2 md:divide-x md:divide-y-0 dark:divide-white/[0.06]">
        {sides.map((s) => (
          <section key={s.role} aria-label={`${s.role} statement`} className="min-w-0 py-4 first:pt-0 last:pb-0 md:py-0 md:first:pr-6 md:last:pl-6">
            <h4 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
              <span className="break-words">{s.name}</span>
              <span className="text-xs font-normal text-muted-foreground">{s.id === user.id ? `${s.role} (You)` : s.role}</span>
            </h4>
            {s.raised ? (
              <>
                <p className="mt-0.5 text-xs text-muted-foreground tabular">
                  Raised <time dateTime={view.openedAt}>{stampLine(view.openedAt)}</time>
                </p>
                <p className="mt-3 text-sm leading-relaxed text-pretty break-words whitespace-pre-line">{view.reason}</p>
              </>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-pretty text-muted-foreground">
                {view.status === 'RESOLVED' ? 'No written response was submitted.' : 'No written response submitted yet.'}
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}

function Preview({ id, name }: { id: number; name: string | null }) {
  const [failed, setFailed] = useState(false)
  const type = previewType(name)
  if (!type) return null

  async function show() {
    setFailed(false)
    // Opened during the click so the popup blocker allows it; filled once the file arrives.
    const tab = window.open('', '_blank')
    if (!tab) return setFailed(true)
    tab.opener = null
    try {
      const res = await fetch(api.deliverables.downloadUrl(id), { credentials: 'same-origin' })
      if (!res.ok) throw new Error(`Preview failed with ${res.status}`)
      const url = URL.createObjectURL(new Blob([await res.arrayBuffer()], { type }))
      tab.location.replace(url)
      window.setTimeout(() => URL.revokeObjectURL(url), 5 * 60_000)
    } catch {
      tab.close()
      setFailed(true)
    }
  }

  return (
    <>
      {failed && (
        <span role="alert" className="text-xs text-rose-700 dark:text-rose-300">
          Preview did not open. Try Download.
        </span>
      )}
      <Button variant="outline" className={cn(PRESS, HAIRLINE)} onClick={() => void show()} aria-label={`Preview ${name} in a new tab`}>
        <Eye strokeWidth={STROKE} aria-hidden /> Preview
      </Button>
    </>
  )
}

function Evidence({ c, technical }: { c: Case; technical: boolean }) {
  const v = c.view
  return (
    <section aria-label="Evidence" className={cn('border-t px-5 py-5 sm:px-6', RULE)}>
      <h3 className={LABEL}>Evidence</h3>
      {v.latestDeliverableId ? (
        <>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <div className="min-w-0">
              <p className="text-sm font-medium break-all">{v.latestDeliverableName}</p>
              <p className="mt-0.5 text-xs text-pretty text-muted-foreground tabular">
                Uploaded by {displayName(c.contract.freelancerName)}
                {v.latestDeliverableUploadedAt && ` · ${stampLine(v.latestDeliverableUploadedAt)}`}
                {` · ${formatBytes(v.latestDeliverableSizeBytes)}`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Preview id={v.latestDeliverableId} name={v.latestDeliverableName} />
              <Button asChild variant="outline" className={cn(PRESS, HAIRLINE)}>
                <a href={api.deliverables.downloadUrl(v.latestDeliverableId)} aria-label={`Download ${v.latestDeliverableName}`}>
                  <Download strokeWidth={STROKE} aria-hidden /> Download
                </a>
              </Button>
            </div>
          </div>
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
            <h2 className="text-xl leading-snug font-semibold tracking-tight text-pretty break-words">{milestone.title}</h2>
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
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" className={cn(PRESS, HAIRLINE)} onClick={() => setTimeline(true)}>
            <Clock strokeWidth={STROKE} aria-hidden /> Case timeline
          </Button>
          <div className={cn('flex flex-wrap items-center gap-2', arbitrates && 'w-full justify-end sm:w-auto')}>
            <Button asChild variant="outline" className={cn(PRESS, HAIRLINE)}>
              <Link to={`/contracts/${contract.id}`} state={{ contractId: contract.id, milestoneId: milestone.id }}>
                Open contract <ArrowRight strokeWidth={STROKE} aria-hidden />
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

      <CaseTimeline c={c} cases={cases} ledger={ledger} open={timeline} onClose={() => setTimeline(false)} />
    </article>
  )
}
