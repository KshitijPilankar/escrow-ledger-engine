/*
 * Shared logic for the V3 and V4 Overview candidates: one source for the action queue, the balance
 * figures, per-contract milestone figures and the ledger feed, so both variants count the same things.
 *
 * Rules both variants follow (from the brief): no counts beside headings, the header counts exactly the
 * items the action list shows, no ".00" on whole rupees, no blur, no transition-all, no glow on hover.
 */
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { formatInrShort, formatRelative, type ContractDetail, type LedgerTxType, type MilestoneStatus, type SessionUser, type UserRole } from '@/lib/api'
import { greeting, greetingName } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { attentionItems, type AttentionItem } from '../attention'
import { useCases, type Case } from '../cases'
import { Quickstart } from '../Insights'
import { STROKE, SURFACE } from '../shell-kit'

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Hover is a colour change only: 150 ms, ease-out. */
export const ROW =
  'transition-colors duration-150 ease-out outline-none hover:bg-muted/50 focus-visible:bg-muted/60 dark:hover:bg-white/[0.025] dark:focus-visible:bg-white/[0.04]'

/** Hairline used between rows and under headings. */
export const RULE = 'border-border dark:border-white/[0.07]'

export { STROKE, SURFACE }

/* ================================================================ data hook */

export function useOverview() {
  const { user } = useSession() as { user: SessionUser }
  const ws = useWorkspace()
  const items = useMemo(() => (ws.data ? attentionItems(user, ws.data.contracts) : []), [user, ws.data])
  return { user, ...ws, items }
}

/* ================================================================ small pieces */

export function QuietLink({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex shrink-0 items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      {children}
      <ArrowRight className="size-3.5 transition-[translate] duration-150 ease-out group-hover:translate-x-0.5" strokeWidth={STROKE} aria-hidden />
    </Link>
  )
}

/** Typography-only heading row: title on the left, an optional quiet link on the right. Never a count. */
export function SectionTitle({ id, title, link, className }: { id: string; title: string; link?: { to: string; label: string }; className?: string }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3', className)}>
      <h2 id={id} className="text-sm font-medium">
        {title}
      </h2>
      {link && (
        <QuietLink to={link.to} className="text-xs">
          {link.label}
        </QuietLink>
      )}
    </div>
  )
}

export function ErrorBanner({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-6 flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
      <AlertCircle className="size-4 shrink-0" strokeWidth={STROKE} aria-hidden /> {error}
      <Button size="sm" variant="outline" className="ml-auto h-7 rounded-md" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

/* ================================================================ header */

/** The status line counts the very same items the action list renders: no hidden filter. */
function statusLine(user: SessionUser, data: WorkspaceData, actionCount: number): string {
  const active = data.contracts.filter((c) => c.status === 'ACTIVE').length
  const queue = actionCount ? `${plural(actionCount, 'item')} need${actionCount === 1 ? 's' : ''} your attention` : 'nothing needs your attention'
  switch (user.role) {
    case 'ARBITRATOR':
      return actionCount ? `${plural(actionCount, 'dispute')} waiting for your decision` : 'No disputes waiting for a decision'
    case 'ADMIN':
      return `${plural(active, 'active contract')} on the platform · ${queue}`
    default:
      return data.contracts.length ? `${plural(active, 'active contract')} · ${queue}` : 'No contracts yet'
  }
}

export function OverviewHeader({ user, data, actionCount }: { user: SessionUser; data: WorkspaceData | null; actionCount: number }) {
  const link = user.role === 'ARBITRATOR' ? { to: '/disputes', label: 'Disputes' } : { to: '/inspector', label: 'Ledger inspector' }
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">
          {greeting()}, {greetingName(user.fullName, user.role)}
        </h1>
        {data && <p className="mt-1 text-sm text-muted-foreground">{statusLine(user, data, actionCount)}</p>}
      </div>
      <QuietLink to={link.to}>{link.label}</QuietLink>
    </div>
  )
}

/* ================================================================ balances */

export interface Headline {
  label: string
  paise: number
  /** Secondary figures shown beside the headline. */
  metrics: { label: string; value: string }[]
}

export function headlineFor(user: SessionUser, data: WorkspaceData): Headline {
  const t = escrowTotals(data.contracts)
  const locked = t.locked + t.disputed
  const wallet = data.wallet?.balancePaise ?? 0
  const active = data.contracts.filter((c) => c.status === 'ACTIVE').length
  const activeMetric = { label: active === 1 ? 'active contract' : 'active contracts', value: String(active) }
  switch (user.role) {
    case 'CLIENT':
      return {
        label: 'Protected in escrow',
        paise: locked,
        metrics: [{ label: 'released', value: formatInrShort(t.released) }, { label: 'wallet', value: formatInrShort(wallet) }, activeMetric],
      }
    case 'FREELANCER':
      return {
        label: 'Locked for you in escrow',
        paise: locked,
        metrics: [{ label: 'released to you', value: formatInrShort(t.released) }, { label: 'wallet', value: formatInrShort(wallet) }, activeMetric],
      }
    case 'ARBITRATOR': {
      const queue = data.disputes ?? []
      return {
        label: 'Under dispute',
        paise: queue.reduce((s, d) => s + d.amountPaise, 0),
        metrics: [{ label: 'locked platform-wide', value: formatInrShort(locked) }, { label: 'released', value: formatInrShort(t.released) }, { label: queue.length === 1 ? 'open case' : 'open cases', value: String(queue.length) }],
      }
    }
    case 'ADMIN': {
      const accounts = data.accounts ?? []
      const escrow = accounts.filter((a) => a.type === 'ESCROW').reduce((s, a) => s + a.balancePaise, 0)
      const wallets = accounts.filter((a) => a.type === 'WALLET').reduce((s, a) => s + a.balancePaise, 0)
      return {
        label: 'Held in escrow',
        paise: accounts.length ? escrow : locked,
        metrics: [{ label: 'released', value: formatInrShort(t.released) }, { label: 'in member wallets', value: formatInrShort(wallets) }, activeMetric],
      }
    }
  }
}

export function share(part: number, total: number): string {
  if (!part || !total) return '0%'
  const pct = (part / total) * 100
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`
}

/** Locked (indigo), released (emerald), still to fund (zinc). Disputed money counts as locked here. */
export function allocationParts(data: WorkspaceData) {
  const t = escrowTotals(data.contracts)
  return [
    { key: 'locked', label: 'Locked', value: t.locked + t.disputed, bar: 'bg-indigo-500' },
    { key: 'released', label: 'Released', value: t.released, bar: 'bg-emerald-500' },
    { key: 'pending', label: 'Awaiting funds', value: t.pending, bar: 'bg-zinc-300 dark:bg-zinc-700' },
  ]
}

/* ================================================================ action queue */

export type ActionKind = 'review' | 'fund' | 'reclaim' | 'deliver' | 'accept' | 'dispute' | 'wait' | 'auto' | 'other'

export const kindOf = (it: AttentionItem): ActionKind => {
  const k = it.key.slice(0, it.key.indexOf('-'))
  return (['review', 'fund', 'reclaim', 'deliver', 'accept', 'dispute', 'wait', 'auto'].includes(k) ? k : 'other') as ActionKind
}

/** Amber for disputes and problems, zinc for watch-only, indigo for money to move. */
export function accentFor(it: AttentionItem): { bar: string; text: string } {
  if (it.tone === 'warning') return { bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' }
  if (it.tone === 'neutral') return { bar: 'bg-zinc-400 dark:bg-zinc-500', text: 'text-muted-foreground' }
  return { bar: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400' }
}

/** The button text: says what happens and, when money moves, how much. */
export function ctaLabel(it: AttentionItem, role: UserRole): string {
  const amount = it.milestone ? formatInrShort(it.milestone.amountPaise) : ''
  switch (kindOf(it)) {
    case 'review':
      return `Review & release ${amount}`
    case 'fund':
      return `Fund ${amount}`
    case 'reclaim':
      return `Reclaim ${amount}`
    case 'deliver':
      return 'Upload deliverable'
    case 'accept':
      return 'Review invite'
    case 'dispute':
      return role === 'ARBITRATOR' ? 'Decide dispute' : 'Open dispute'
    case 'wait':
      return 'Open dispute'
    default:
      return 'Open'
  }
}

/** Urgency in words: "Due in 3 days", "Auto-releases in 3 d". */
export function urgencyFor(it: AttentionItem): string {
  const m = it.milestone
  const kind = kindOf(it)
  if ((kind === 'fund' || kind === 'deliver') && m) {
    const when = formatRelative(m.dueAt)
    return new Date(m.dueAt).getTime() >= Date.now() ? `Due ${when}` : `Was due ${when}`
  }
  if (kind === 'review' || kind === 'auto') return it.detail.endsWith(' left') ? `Auto-releases in ${it.detail.slice(0, -5)}` : it.detail
  return it.detail
}

/** Title for a card: what happened, in words; the button carries the amount. */
export function titleFor(it: AttentionItem): string {
  const m = it.milestone?.title
  switch (kindOf(it)) {
    case 'review':
      return m ? `${m} delivered` : 'Work delivered for review'
    case 'fund':
      return m ? `${m} needs funding` : 'Next milestone needs funding'
    case 'reclaim':
      return 'Nothing delivered after the due date'
    case 'wait':
      return 'Dispute in arbitration'
    default:
      return it.verb
  }
}

/** Short CTA for a single prominent button ("Review & release", "Fund"), amount already in the title. */
export function shortCta(it: AttentionItem, role: UserRole): string {
  switch (kindOf(it)) {
    case 'review':
      return 'Review & release'
    case 'fund':
      return 'Fund milestone'
    case 'reclaim':
      return 'Reclaim'
    default:
      return ctaLabel(it, role)
  }
}

/* ================================================================ waiting on others */

export interface WaitingRow {
  key: string
  text: string
  meta: string
  at: number
  contractId: number
}

/** What the other side is doing right now: fills the rail with facts, not decoration. Client and freelancer only. */
export function waitingOnOthers(user: SessionUser, data: WorkspaceData, limit = 4): WaitingRow[] {
  const out: WaitingRow[] = []
  for (const c of data.contracts) {
    if (user.role === 'CLIENT' && c.clientId === user.id) {
      if (c.status === 'DRAFT') out.push({ key: `acc-${c.id}`, text: `${c.freelancerName} to accept the contract`, meta: c.title, at: new Date(c.createdAt).getTime(), contractId: c.id })
      for (const m of c.milestones) {
        if (m.status === 'FUNDED') {
          const due = new Date(m.dueAt).getTime()
          out.push({ key: `w-${m.id}`, text: `${c.freelancerName.split(' ')[0]} is working on ${m.title}`, meta: `${due >= Date.now() ? 'Due' : 'Was due'} ${formatRelative(m.dueAt)}`, at: due, contractId: c.id })
        }
      }
    }
    if (user.role === 'FREELANCER' && c.freelancerId === user.id) {
      for (const m of c.milestones) {
        if (m.status === 'SUBMITTED' && m.reviewDeadline)
          out.push({ key: `r-${m.id}`, text: `${c.clientName.split(' ')[0]} is reviewing ${m.title}`, meta: `Auto-releases ${formatRelative(m.reviewDeadline)}`, at: new Date(m.reviewDeadline).getTime(), contractId: c.id })
        else if (m.status === 'PENDING_FUNDING' && c.status === 'ACTIVE')
          out.push({ key: `f-${m.id}`, text: `${c.clientName.split(' ')[0]} to fund ${m.title}`, meta: `Due ${formatRelative(m.dueAt)}`, at: new Date(m.dueAt).getTime(), contractId: c.id })
      }
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, limit)
}

export function useOpenAction() {
  const navigate = useNavigate()
  return (it: AttentionItem) => navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })
}

/* ================================================================ contracts */

export function counterparty(c: ContractDetail, role: UserRole): string {
  if (c.status === 'DRAFT') return role === 'FREELANCER' ? `Invite from ${c.clientName}` : `Awaiting ${c.freelancerName}`
  if (role === 'CLIENT') return c.freelancerName
  if (role === 'FREELANCER') return c.clientName
  return `${c.clientName} → ${c.freelancerName}`
}

export type PipState = 'released' | 'locked' | 'disputed' | 'pending' | 'refunded'

export const PIP: Record<PipState, { label: string; bar: string; text: string }> = {
  released: { label: 'Released', bar: 'bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
  locked: { label: 'Locked', bar: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400' },
  disputed: { label: 'Disputed', bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
  pending: { label: 'Awaiting funds', bar: 'bg-zinc-300 dark:bg-zinc-700', text: 'text-muted-foreground' },
  refunded: { label: 'Refunded', bar: 'bg-zinc-400/60 dark:bg-zinc-600/70', text: 'text-muted-foreground' },
}

const PIP_OF: Partial<Record<MilestoneStatus, PipState>> = {
  RELEASED: 'released',
  FUNDED: 'locked',
  SUBMITTED: 'locked',
  DISPUTED: 'disputed',
  PENDING_FUNDING: 'pending',
  REFUNDED: 'refunded',
}

export function liveMilestones(c: ContractDetail) {
  return [...c.milestones].filter((m) => m.status !== 'CANCELLED').sort((a, b) => a.seq - b.seq)
}

export function pipsFor(c: ContractDetail): { id: number; title: string; state: PipState; amount: number }[] {
  return liveMilestones(c).map((m) => ({ id: m.id, title: m.title, state: PIP_OF[m.status] ?? 'pending', amount: m.amountPaise }))
}

/** Value per state for one contract, in display order. Refunded money is left out of the bar. */
export function contractBreakdown(c: ContractDetail) {
  const order: PipState[] = ['released', 'locked', 'disputed', 'pending']
  const pips = pipsFor(c)
  const total = pips.filter((p) => p.state !== 'refunded').reduce((s, p) => s + p.amount, 0)
  const parts = order
    .map((state) => {
      const of = pips.filter((p) => p.state === state)
      return { state, value: of.reduce((s, p) => s + p.amount, 0), count: of.length }
    })
    .filter((p) => p.value > 0)
  return { total, parts, count: pips.length, released: pips.filter((p) => p.state === 'released').length }
}

export function useLiveContracts(data: WorkspaceData) {
  return useMemo(
    () =>
      data.contracts
        .filter((c) => c.status === 'ACTIVE' || c.status === 'DRAFT')
        .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'ACTIVE' ? -1 : 1)),
    [data.contracts],
  )
}

/** The first unsettled milestone and where it stands, from the viewer's side. */
export function nextStep(c: ContractDetail, role: UserRole): string | null {
  if (c.status === 'DRAFT') return role === 'FREELANCER' ? 'Waiting for you to accept' : `Waiting for ${c.freelancerName.split(' ')[0]} to accept`
  const m = liveMilestones(c).find((x) => x.status !== 'RELEASED' && x.status !== 'REFUNDED')
  if (!m) return null
  switch (m.status) {
    case 'SUBMITTED':
      return `${m.title} · ${role === 'CLIENT' ? 'waiting for your review' : 'in review'}`
    case 'FUNDED':
      return `${m.title} · in progress, due ${formatRelative(m.dueAt)}`
    case 'DISPUTED':
      return `${m.title} · in arbitration`
    case 'PENDING_FUNDING':
      return `${m.title} · ${role === 'CLIENT' ? 'ready for you to fund' : 'waiting for funds'}`
    default:
      return m.title
  }
}

export function progressText(c: ContractDetail): string {
  const b = contractBreakdown(c)
  if (!b.count) return 'No milestones yet'
  return `${b.released} of ${b.count} released`
}

/* ================================================================ ledger feed */

export interface MovementRow {
  key: string
  label: string
  tone: string
  title: string
  when: string
  amount: string
}

const MOVE: Record<LedgerTxType, { label: string; tone: string }> = {
  FUND: { label: 'Locked', tone: 'text-indigo-600 dark:text-indigo-400' },
  RELEASE: { label: 'Released', tone: 'text-emerald-700 dark:text-emerald-400' },
  REFUND: { label: 'Refunded', tone: 'text-muted-foreground' },
}

function ledgerMoves(data: WorkspaceData, limit: number): MovementRow[] {
  if (!data.ledger) return []
  return [...data.ledger]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
    .slice(0, limit)
    .map((r) => ({ key: `tx-${r.transactionId}`, ...MOVE[r.type], title: r.milestoneTitle, when: formatRelative(r.createdAt), amount: formatInrShort(r.amountPaise) }))
}

function disputeMoves(cases: Case[], limit: number): MovementRow[] {
  return cases
    .flatMap(({ view: v, contract: c, milestone: m }) => {
      const title = `${m.title} · ${c.title}`
      const amount = formatInrShort(m.amountPaise)
      const events = [{ at: v.openedAt, row: { key: `o-${v.id}`, label: 'Opened', tone: 'text-amber-700 dark:text-amber-400', title, amount, when: formatRelative(v.openedAt) } }]
      if (v.status === 'RESOLVED' && v.resolvedAt) {
        events.push({ at: v.resolvedAt, row: { key: `r-${v.id}`, ...MOVE[v.resolution === 'RELEASE' ? 'RELEASE' : 'REFUND'], title, amount, when: formatRelative(v.resolvedAt) } })
      }
      return events
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit)
    .map((e) => e.row)
}

/** Ledger rows for roles that can read the ledger; the arbitrator gets disputes opened and decided. */
export function useMoves(data: WorkspaceData, version: Date | null, limit: number) {
  const viaLedger = !!data.ledger
  const { cases, error } = useCases(viaLedger ? undefined : data.contracts, version)
  return {
    viaLedger,
    loading: !viaLedger && !cases && !error,
    error,
    rows: viaLedger ? ledgerMoves(data, limit) : disputeMoves(cases ?? [], limit),
    title: viaLedger ? 'Recent ledger movements' : 'Recent disputes',
    link: viaLedger ? { to: '/payments', label: 'All transactions' } : { to: '/disputes', label: 'Disputes centre' },
    empty: viaLedger ? 'No money has moved yet. Locked milestones show up here.' : error ? 'We could not load past disputes. Open the Disputes centre to try again.' : 'No disputes have been opened.',
  }
}

export function MoveRow({ r, className }: { r: MovementRow; className?: string }) {
  return (
    <li className={cn('grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3', className)}>
      <span className={cn('text-xs font-medium', r.tone)}>{r.label}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm">{r.title}</span>
        <span className="block text-xs text-muted-foreground">{r.when}</span>
      </span>
      <span className="text-right text-sm font-medium tabular">{r.amount}</span>
    </li>
  )
}

/* ================================================================ empty state */

/** True when the person has nothing yet and the page should be the three-step checklist. */
export function isFirstRun(user: SessionUser, data: WorkspaceData): boolean {
  return (user.role === 'CLIENT' || user.role === 'FREELANCER') && data.contracts.length === 0
}

export function FirstRun({ user, data, className }: { user: SessionUser; data: WorkspaceData; className?: string }) {
  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden', className)} aria-labelledby="first-run-title">
      <div className="px-5 pt-5 pb-2">
        <h2 id="first-run-title" className="text-base font-medium">
          {user.role === 'CLIENT' ? 'Start your first escrow contract' : 'Get your first escrow payout'}
        </h2>
      </div>
      <Quickstart user={user} contracts={data.contracts} />
    </section>
  )
}
