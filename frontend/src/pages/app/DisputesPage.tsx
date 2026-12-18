import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, CheckCircle2, Copy, Download, FileText, Fingerprint, Gavel, Loader2, Quote, Scale, ShieldCheck } from 'lucide-react'
import { cn } from 'cn'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { GLIDE } from '@/lib/motion'
import { api, formatInr, formatRelative, formatWhenFull, type ContractDetail, type MilestoneDisputeView, type MilestoneResponse, type SessionUser } from '@/lib/api'
import { formatBytes } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { PageHeader } from './page-header'
import { useActions } from './workspace/actions'

interface Case {
  view: MilestoneDisputeView
  contract: ContractDetail
  milestone: MilestoneResponse
}

type Tab = 'OPEN' | 'RESOLVED'

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await task(items[i])
      }
    }),
  )
  return out
}

/** Every dispute on every milestone this user can see, newest first. */
function useCases(contracts: ContractDetail[] | undefined, version: Date | null) {
  const [cases, setCases] = useState<Case[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!contracts) return
    let alive = true
    const targets = contracts.flatMap((c) => c.milestones.filter((m) => m.latestDisputeStatus !== null).map((m) => ({ c, m })))
    mapLimit(targets, 6, async ({ c, m }) => {
      const views = await api.milestones.disputes(m.id)
      return views.map((view) => ({ view, contract: c, milestone: m }))
    })
      .then((lists) => {
        if (!alive) return
        setCases(lists.flat().sort((a, b) => b.view.openedAt.localeCompare(a.view.openedAt)))
        setError('')
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'We could not load the disputes.'))
    return () => {
      alive = false
    }
  }, [contracts, version])
  return { cases, error }
}

function CopyHash({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(hash).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        })
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      aria-label="Copy SHA-256"
    >
      {copied ? <Check className="size-3.5 text-emerald-600" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function CaseDetail({ c, user }: { c: Case; user: SessionUser }) {
  const { open } = useActions()
  const navigate = useNavigate()
  const v = c.view
  const isOpen = v.status === 'OPEN'
  const released = v.resolution === 'RELEASE'

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-medium tracking-[-0.02em]">{c.milestone.title}</h2>
              <StatusPill status={v.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {c.contract.title} · {c.contract.clientName} vs {c.contract.freelancerName}
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">{isOpen ? 'Locked in escrow' : released ? 'Released to freelancer' : 'Refunded to client'}</p>
            <p className="text-2xl font-medium tracking-[-0.02em] tabular">{formatInr(c.milestone.amountPaise)}</p>
          </div>
        </div>

        <figure className="mt-5 rounded-xl bg-muted/60 p-4">
          <Quote className="size-4 text-muted-foreground" aria-hidden />
          <blockquote className="mt-2 text-[15px] leading-relaxed">{v.reason}</blockquote>
          <figcaption className="mt-2 text-xs text-muted-foreground" title={formatWhenFull(v.openedAt)}>
            Raised by {v.openedByName} · {formatRelative(v.openedAt)}
          </figcaption>
        </figure>

        <div className="mt-5 flex flex-wrap gap-2">
          {isOpen && user.role === 'ARBITRATOR' && (
            <Button className="h-9 rounded-full bg-amber-400 text-amber-950 hover:bg-amber-300" onClick={() => open({ kind: 'resolve', contract: c.contract, milestone: c.milestone })}>
              <Gavel aria-hidden /> Decide this dispute
            </Button>
          )}
          <Button variant="outline" className="h-9 rounded-full" onClick={() => navigate('/contracts', { state: { contractId: c.contract.id, milestoneId: c.milestone.id, at: Date.now() } })}>
            Open in contracts
          </Button>
          <Button variant="ghost" className="h-9 rounded-full" onClick={() => open({ kind: 'disputes', contract: c.contract, milestone: c.milestone })}>
            Full history
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
        <h3 className="flex items-center gap-2 text-base font-medium">
          <ShieldCheck className="size-4 text-primary" aria-hidden /> Evidence
        </h3>
        {v.latestDeliverableId ? (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border p-3">
              <span className="grid size-10 place-items-center rounded-lg bg-accent">
                <FileText className="size-5 text-primary" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{v.latestDeliverableName}</p>
                <p className="text-xs text-muted-foreground">
                  {formatBytes(v.latestDeliverableSizeBytes)} · {v.latestDeliverableContentType || 'file'} · uploaded {formatRelative(v.latestDeliverableUploadedAt)}
                </p>
              </div>
              <Button asChild size="sm" variant="outline" className="h-8 rounded-full">
                <a href={api.deliverables.downloadUrl(v.latestDeliverableId)}>
                  <Download aria-hidden /> Download
                </a>
              </Button>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Fingerprint className="size-3.5" aria-hidden /> SHA-256 fingerprint
                </p>
                {v.latestDeliverableSha256 && <CopyHash hash={v.latestDeliverableSha256} />}
              </div>
              <p className="mt-1.5 rounded-lg bg-muted p-2.5 font-mono text-[11px] leading-relaxed break-all">{v.latestDeliverableSha256}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">Recorded at upload. A downloaded copy that hashes differently is not the delivered file.</p>
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">Nothing was delivered before this dispute was raised. The case rests on the written reasons.</p>
        )}
      </div>

      <div className="rounded-2xl border bg-card p-5 shadow-xs sm:p-6">
        <h3 className="flex items-center gap-2 text-base font-medium">
          <Scale className="size-4 text-amber-600" aria-hidden /> Decision
        </h3>
        {isOpen ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {user.role === 'ARBITRATOR'
              ? 'Read both sides and check the evidence, then release to the freelancer or refund the client.'
              : 'Waiting for a neutral arbitrator. The money stays locked until they decide.'}
          </p>
        ) : (
          <div className="mt-3 space-y-2 text-sm">
            <p className="flex items-center gap-2 font-medium">
              <CheckCircle2 className={cn('size-4', released ? 'text-emerald-600' : 'text-rose-600')} aria-hidden />
              {released ? `Released to ${c.contract.freelancerName}` : `Refunded to ${c.contract.clientName}`}
            </p>
            <p className="text-muted-foreground" title={formatWhenFull(v.resolvedAt)}>
              Decided by {v.resolvedByName ?? 'the arbitrator'} · {formatRelative(v.resolvedAt)}
            </p>
            {v.notes && <p className="rounded-lg bg-muted/60 p-3 leading-relaxed">“{v.notes}”</p>}
          </div>
        )}
      </div>
    </div>
  )
}

export default function DisputesPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, lastUpdated } = useWorkspace()
  const location = useLocation()
  const { cases, error } = useCases(data?.contracts, lastUpdated)
  const [tab, setTab] = useState<Tab>('OPEN')
  const [selected, setSelected] = useState<number | null>(null)

  // Arrivals from the overview or Cmd+K name a milestone; open its latest case.
  useEffect(() => {
    const st = location.state as { milestoneId?: number } | null
    if (!st?.milestoneId || !cases) return
    const hit = cases.find((c) => c.milestone.id === st.milestoneId)
    if (hit) {
      setTab(hit.view.status === 'OPEN' ? 'OPEN' : 'RESOLVED')
      setSelected(hit.view.id)
    }
  }, [location.state, cases])

  const open = useMemo(() => (cases ?? []).filter((c) => c.view.status === 'OPEN'), [cases])
  const resolved = useMemo(() => (cases ?? []).filter((c) => c.view.status === 'RESOLVED'), [cases])
  const list = tab === 'OPEN' ? open : resolved
  const current = list.find((c) => c.view.id === selected) ?? list[0] ?? null
  const lockedPaise = open.reduce((s, c) => s + c.milestone.amountPaise, 0)

  const title = user.role === 'ARBITRATOR' ? 'Decision queue' : 'Disputes'
  const eyebrow = user.role === 'ARBITRATOR' ? 'Dispute resolution centre · arbitrator' : user.role === 'ADMIN' ? 'Dispute resolution centre · all contracts' : 'Dispute resolution centre · your contracts'

  if ((loading && !data) || (!cases && !error)) {
    return (
      <div className="space-y-6" aria-busy>
        <PageHeader eyebrow={eyebrow} title={title} aside={<Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading" />} />
        <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-80 rounded-2xl" />
          <Skeleton className="h-80 rounded-2xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={eyebrow}
        title={title}
        aside={
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-xs text-muted-foreground">Open</p>
              <p className="text-lg font-medium tabular">{open.length}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Locked under dispute</p>
              <p className="text-lg font-medium tabular">{formatInr(lockedPaise)}</p>
            </div>
          </div>
        }
      />

      {error && (
        <div role="alert" className="rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex gap-1 border-b" role="tablist" aria-label="Dispute status">
        {(
          [
            ['OPEN', user.role === 'ARBITRATOR' ? 'Awaiting decision' : 'Open', open.length],
            ['RESOLVED', user.role === 'ARBITRATOR' ? 'Decided' : 'Resolved', resolved.length],
          ] as const
        ).map(([k, label, n]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k)
              setSelected(null)
            }}
            className={cn('relative px-3 pt-1 pb-3 text-sm transition-colors outline-none', tab === k ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {label}
            <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground tabular">{n}</span>
            {tab === k && <motion.span layoutId="disputes-tab" transition={GLIDE} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <CheckCircle2 className="mx-auto size-7 text-emerald-500" aria-hidden />
          <p className="mt-3 font-medium">{tab === 'OPEN' ? 'No open disputes' : 'No resolved disputes yet'}</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {tab === 'OPEN'
              ? user.role === 'ARBITRATOR'
                ? 'When a client or freelancer raises a dispute, it lands here for your decision.'
                : 'If a delivery goes wrong, open a dispute from the milestone. The money stays locked until an arbitrator decides.'
              : 'Decided cases, with the evidence and the arbitrator’s notes, are kept here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <ul className="flex flex-col gap-1.5 lg:sticky lg:top-4 lg:max-h-[75vh] lg:self-start lg:overflow-y-auto max-lg:flex-row max-lg:overflow-x-auto max-lg:pb-1 max-lg:[&>*]:min-w-64">
            {list.map((c) => {
              const active = current?.view.id === c.view.id
              return (
                <li key={c.view.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(c.view.id)}
                    aria-current={active || undefined}
                    className={cn(
                      'relative w-full rounded-xl border p-3.5 text-left transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      active ? 'border-foreground/20 bg-card shadow-sm' : 'border-transparent bg-card/60 hover:border-border hover:bg-card',
                    )}
                  >
                    {active && <motion.span layoutId="case-active" transition={GLIDE} className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-amber-500" />}
                    <p className="truncate text-sm font-medium">{c.milestone.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{c.contract.title}</p>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{formatRelative(c.view.openedAt)}</span>
                      <span className="font-medium tabular">{formatInr(c.milestone.amountPaise)}</span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
          <AnimatePresence mode="wait">
            {current && (
              <motion.div key={current.view.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }} className="min-w-0">
                <CaseDetail c={current} user={user} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
