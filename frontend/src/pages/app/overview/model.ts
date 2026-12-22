/*
 * Overview data model: every figure, label and list the five Overview components show, derived in one
 * place so the header, the rail and the cards always count the same things.
 *
 * Self-contained on purpose: `overview-variants/` is a temporary backup and will be deleted.
 */
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatInrShort, formatRelative, type ContractDetail, type LedgerTxType, type MilestoneResponse, type MilestoneStatus, type SessionUser, type UserRole } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { attentionItems, type AttentionItem } from '../attention'
import { useCases, type Case } from '../cases'

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const first = (name: string) => name.split(' ')[0]

/* ================================================================ data hook */

export function useOverview() {
  const { user } = useSession() as { user: SessionUser }
  const ws = useWorkspace()
  const items = useMemo(() => (ws.data ? attentionItems(user, ws.data.contracts) : []), [user, ws.data])
  return { user, ...ws, items }
}

/** Client or freelancer with no money moved yet: the cashflow slot becomes the three-step checklist. */
export function isFirstRun(user: SessionUser, data: WorkspaceData): boolean {
  if (user.role !== 'CLIENT' && user.role !== 'FREELANCER') return false
  return data.contracts.length === 0 || (data.ledger !== null && data.ledger.length === 0)
}

/* ================================================================ header */

/** Counts exactly the items "Needs your action" renders: no hidden filter. */
export function statusLine(user: SessionUser, data: WorkspaceData, actionCount: number): string {
  const active = data.contracts.filter((c) => c.status === 'ACTIVE').length
  const waiting = actionCount ? `${plural(actionCount, 'item')} waiting on you` : 'nothing waiting on you'
  switch (user.role) {
    case 'ARBITRATOR':
      return actionCount ? `${plural(actionCount, 'dispute')} waiting for your decision` : 'No disputes waiting for a decision'
    case 'ADMIN':
      return `${plural(active, 'active contract')} on the platform · ${actionCount ? `${plural(actionCount, 'item')} to watch` : 'nothing to watch'}`
    default:
      return data.contracts.length ? `${plural(active, 'active contract')} · ${waiting}` : 'No contracts yet'
  }
}

/* ================================================================ balances */

export interface Figure {
  label: string
  paise: number
  note: string
}

const HELD: MilestoneStatus[] = ['FUNDED', 'SUBMITTED', 'DISPUTED']

export function figuresFor(user: SessionUser, data: WorkspaceData): Figure[] {
  const t = escrowTotals(data.contracts)
  const ms = data.contracts.flatMap((c) => c.milestones)
  const held = ms.filter((m) => HELD.includes(m.status)).length
  const settled = ms.filter((m) => m.status === 'RELEASED').length
  const locked = t.locked + t.disputed
  const wallet = data.wallet?.balancePaise ?? 0

  switch (user.role) {
    case 'CLIENT':
      return [
        { label: 'Locked in escrow', paise: locked, note: `${plural(held, 'milestone')} held` },
        { label: 'Released to freelancers', paise: t.released, note: `${plural(settled, 'milestone')} settled` },
        { label: 'Available wallet', paise: wallet, note: 'Refunds land here' },
      ]
    case 'FREELANCER':
      return [
        { label: 'Secured in escrow', paise: locked, note: `${plural(held, 'milestone')} held for you` },
        { label: 'Earned & released', paise: t.released, note: `${plural(settled, 'milestone')} paid out` },
        { label: 'Available wallet', paise: wallet, note: 'Payouts land here' },
      ]
    case 'ARBITRATOR': {
      const queue = data.disputes ?? []
      return [
        { label: 'Under dispute', paise: queue.reduce((s, d) => s + d.amountPaise, 0), note: `${plural(queue.length, 'open case')}` },
        { label: 'Locked in escrow', paise: locked, note: `${plural(held, 'milestone')} held platform-wide` },
        { label: 'Released', paise: t.released, note: `${plural(settled, 'milestone')} settled` },
      ]
    }
    case 'ADMIN': {
      const accounts = data.accounts ?? []
      const escrow = accounts.filter((a) => a.type === 'ESCROW').reduce((s, a) => s + a.balancePaise, 0)
      const wallets = accounts.filter((a) => a.type === 'WALLET')
      return [
        { label: 'Locked in escrow', paise: accounts.length ? escrow : locked, note: `${plural(held, 'milestone')} held` },
        { label: 'Released', paise: t.released, note: `${plural(settled, 'milestone')} settled` },
        { label: 'Member wallets', paise: wallets.reduce((s, a) => s + a.balancePaise, 0), note: `${plural(wallets.length, 'wallet')}` },
      ]
    }
  }
}

/* ================================================================ milestone states (one palette for every bar) */

export type MilestoneState = 'pending' | 'locked' | 'disputed' | 'released' | 'refunded'

/** Strict semantic colours shared by the escrow bar, the contract bars and their legends. */
export const STATE: Record<MilestoneState, { label: string; word: string; bar: string; dot: string }> = {
  pending: { label: 'Awaiting funds', word: 'awaiting', bar: 'bg-zinc-300 dark:bg-zinc-600', dot: 'bg-zinc-400 dark:bg-zinc-500' },
  locked: { label: 'Locked', word: 'locked', bar: 'bg-indigo-500', dot: 'bg-indigo-500' },
  disputed: { label: 'Disputed', word: 'disputed', bar: 'bg-amber-500', dot: 'bg-amber-500' },
  released: { label: 'Released', word: 'released', bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
  refunded: { label: 'Refunded', word: 'refunded', bar: 'bg-rose-500', dot: 'bg-rose-500' },
}

/** Display order: money settled first, then held, then still to come. */
export const STATE_ORDER: MilestoneState[] = ['released', 'locked', 'disputed', 'pending', 'refunded']

const STATE_OF: Partial<Record<MilestoneStatus, MilestoneState>> = {
  PENDING_FUNDING: 'pending',
  FUNDED: 'locked',
  SUBMITTED: 'locked',
  DISPUTED: 'disputed',
  RELEASED: 'released',
  REFUNDED: 'refunded',
}

export const stateOf = (m: MilestoneResponse): MilestoneState => STATE_OF[m.status] ?? 'pending'

export function liveMilestones(c: ContractDetail): MilestoneResponse[] {
  return c.milestones.filter((m) => m.status !== 'CANCELLED').sort((a, b) => a.seq - b.seq)
}

/** Where one milestone stands, in plain words from the viewer's side: "Locked — waiting for your review". */
export function plainStatus(m: MilestoneResponse, role: UserRole, c: ContractDetail): string {
  const other = role === 'FREELANCER' ? first(c.clientName) : first(c.freelancerName)
  switch (m.status) {
    case 'PENDING_FUNDING':
      return role === 'CLIENT' ? 'Awaiting funds — ready for you to fund' : `Awaiting funds — waiting on ${other}`
    case 'FUNDED':
      return role === 'FREELANCER' ? 'Locked — yours to deliver' : `Locked — ${other} is working on it`
    case 'SUBMITTED':
      return role === 'CLIENT' ? 'Locked — waiting for your review' : `Locked — in review with ${other}`
    case 'DISPUTED':
      return 'Disputed — in arbitration'
    case 'RELEASED':
      return role === 'FREELANCER' ? 'Released to you' : 'Released'
    case 'REFUNDED':
      return role === 'CLIENT' ? 'Refunded to you' : 'Refunded'
    default:
      return STATE[stateOf(m)].label
  }
}

export interface ContractLine {
  total: number
  who: string
  /** "1 of 4 released · 12%" (the share is by value, like the meter); a draft says it is not accepted yet. */
  progress: string
  /** Released value as a share of the contract, 0 to 1. Null before there is anything to measure. */
  released: number | null
  disputed: boolean
  /** The milestone that decides what happens next: "Next: Logo and brand guidelines" + "Waiting for your review". */
  focus: { milestone: string | null; status: string }
  /** The quiet escrow balance: "₹77,000 in escrow", "₹28,000 held". */
  held: string | null
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** Everything one Active contracts row says. */
export function contractLine(c: ContractDetail, role: UserRole): ContractLine {
  const ms = liveMilestones(c)
  const sum = (s: MilestoneState) => ms.filter((m) => stateOf(m) === s).reduce((t, m) => t + m.amountPaise, 0)
  const total = ms.reduce((t, m) => t + m.amountPaise, 0)
  const released = total > 0 ? sum('released') / total : null
  const count = ms.filter((m) => m.status === 'RELEASED').length
  const progress = c.status === 'DRAFT' ? 'Not accepted yet' : released === null ? 'No milestones yet' : `${count} of ${ms.length} released · ${Math.round(released * 100)}%`

  let focus: ContractLine['focus'] = { milestone: null, status: 'Nothing left to do' }
  const disputed = ms.find((m) => m.status === 'DISPUTED')
  if (disputed) focus = { milestone: `Disputed: ${disputed.title}`, status: 'In arbitration' }
  else if (c.status === 'DRAFT') focus = { milestone: null, status: role === 'FREELANCER' ? 'Accept the contract to start' : `Waiting for ${first(c.freelancerName)} to accept` }
  else {
    const m = ms.find((x) => x.status !== 'RELEASED' && x.status !== 'REFUNDED')
    if (m) {
      const plain = plainStatus(m, role, c)
      focus = { milestone: `Next: ${m.title}`, status: cap(plain.split(' — ')[1] ?? plain) }
    }
  }

  const inDispute = sum('disputed')
  const locked = sum('locked')
  const pending = sum('pending')
  const held = inDispute
    ? `${formatInrShort(inDispute + locked)} held`
    : locked
      ? `${formatInrShort(locked)} in escrow`
      : pending
        ? `${formatInrShort(pending)} to fund`
        : sum('released')
          ? `${formatInrShort(sum('released'))} released`
          : null

  return { total, who: counterparty(c, role), progress, released, disputed: !!disputed, focus, held }
}

export function counterparty(c: ContractDetail, role: UserRole): string {
  if (role === 'CLIENT') return c.freelancerName
  if (role === 'FREELANCER') return c.clientName
  return `${c.clientName} → ${c.freelancerName}`
}

/** Active and awaiting-acceptance contracts; disputes first, then those with something waiting on you. */
export function useActiveContracts(data: WorkspaceData, items: AttentionItem[]) {
  return useMemo(() => {
    const needsYou = new Set(items.map((it) => it.contract.id))
    const rank = (c: ContractDetail) => (c.milestones.some((m) => m.status === 'DISPUTED') ? 0 : needsYou.has(c.id) ? 1 : c.status === 'ACTIVE' ? 2 : 3)
    return data.contracts
      .filter((c) => c.status === 'ACTIVE' || c.status === 'DRAFT')
      .sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))
  }, [data.contracts, items])
}

export function useOpenContract() {
  const navigate = useNavigate()
  return (contractId: number, milestoneId?: number) => navigate('/contracts', { state: { contractId, milestoneId, at: Date.now() } })
}

/* ================================================================ action queue */

export type ActionKind = 'review' | 'fund' | 'reclaim' | 'deliver' | 'accept' | 'dispute' | 'wait' | 'auto' | 'other'

export const kindOf = (it: AttentionItem): ActionKind => {
  const k = it.key.slice(0, it.key.indexOf('-'))
  return (['review', 'fund', 'reclaim', 'deliver', 'accept', 'dispute', 'wait', 'auto'].includes(k) ? k : 'other') as ActionKind
}

/** 2 px left accent: amber for disputes and problems, zinc for watch-only, indigo for money to move. */
export function accentFor(it: AttentionItem): { bar: string; text: string } {
  if (it.tone === 'warning') return { bar: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' }
  if (it.tone === 'neutral') return { bar: 'bg-zinc-400 dark:bg-zinc-500', text: 'text-muted-foreground' }
  return { bar: 'bg-indigo-500', text: 'text-indigo-600 dark:text-indigo-400' }
}

/** What happened, in words; the footer button carries the amount. */
export function titleFor(it: AttentionItem): string {
  const m = it.milestone?.title
  switch (kindOf(it)) {
    case 'review':
      return m ? `${m} delivered` : 'Work delivered for review'
    case 'fund':
      return m ? `${m} needs funding` : 'Next milestone needs funding'
    case 'reclaim':
      return m ? `${m} was not delivered` : 'Nothing delivered after the due date'
    case 'deliver':
      return m ? `${m} is funded` : 'Milestone funded'
    case 'accept':
      return `${it.contract.clientName} invited you`
    case 'dispute':
      return m ? `${m} is disputed` : 'Dispute open'
    case 'wait':
      return 'Dispute in arbitration'
    default:
      return it.verb
  }
}

/** The urgency line: "Auto-releases in 2 d 23 h", "Due in 3 days", "₹28,000 stays locked". */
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

/** The footer button: what happens and, when money moves, how much. */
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
      return it.milestone?.revisionCount ? 'Upload revised work' : 'Upload deliverable'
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

export interface WaitingRow {
  key: string
  text: string
  meta: string
  at: number
  contractId: number
}

/** What the other side is doing right now. Client and freelancer only. */
export function waitingOnOthers(user: SessionUser, data: WorkspaceData, limit = 4): WaitingRow[] {
  const out: WaitingRow[] = []
  for (const c of data.contracts) {
    if (user.role === 'CLIENT' && c.clientId === user.id) {
      if (c.status === 'DRAFT') out.push({ key: `acc-${c.id}`, text: `${first(c.freelancerName)} to accept ${c.title}`, meta: `Invited ${formatRelative(c.createdAt)}`, at: new Date(c.createdAt).getTime(), contractId: c.id })
      for (const m of c.milestones) {
        if (m.status !== 'FUNDED') continue
        const due = new Date(m.dueAt).getTime()
        out.push({ key: `w-${m.id}`, text: `${first(c.freelancerName)} is working on ${m.title}`, meta: `${due >= Date.now() ? 'Due' : 'Was due'} ${formatRelative(m.dueAt)}`, at: due, contractId: c.id })
      }
    }
    if (user.role === 'FREELANCER' && c.freelancerId === user.id) {
      for (const m of c.milestones) {
        if (m.status === 'SUBMITTED' && m.reviewDeadline)
          out.push({ key: `r-${m.id}`, text: `${first(c.clientName)} is reviewing ${m.title}`, meta: `Auto-releases ${formatRelative(m.reviewDeadline)}`, at: new Date(m.reviewDeadline).getTime(), contractId: c.id })
        else if (m.status === 'PENDING_FUNDING' && c.status === 'ACTIVE')
          out.push({ key: `f-${m.id}`, text: `${first(c.clientName)} to fund ${m.title}`, meta: `Due ${formatRelative(m.dueAt)}`, at: new Date(m.dueAt).getTime(), contractId: c.id })
      }
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, limit)
}

/* ================================================================ ledger movements */

export type MoveKind = 'locked' | 'released' | 'refunded' | 'disputed'

export interface Movement {
  key: string
  kind: MoveKind
  /** ISO instant */
  at: string
  milestone: string
  milestoneId: number
  contract: string
  contractId: number
  who: string | null
  amount: string
  /** Dispute rows only: who opened it or how it ended. */
  detail?: string
}

/** What the log can be narrowed to; refunds show under "all". */
export type MoveFilter = 'all' | 'locked' | 'released'

const KIND_OF: Record<LedgerTxType, MoveKind> = { FUND: 'locked', RELEASE: 'released', REFUND: 'refunded' }

function ledgerMoves(data: WorkspaceData, role: UserRole): Movement[] {
  const contracts = new Map(data.contracts.map((c) => [c.id, c]))
  return [...(data.ledger ?? [])]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
    .map((r) => {
      const c = contracts.get(r.contractId)
      return {
        key: `tx-${r.transactionId}`,
        kind: KIND_OF[r.type],
        at: r.createdAt,
        milestone: r.milestoneTitle,
        milestoneId: r.milestoneId,
        contract: c?.title ?? `Contract ${r.contractId}`,
        contractId: r.contractId,
        who: c ? counterparty(c, role) : null,
        amount: formatInrShort(r.amountPaise),
      }
    })
}

/** The arbitrator cannot read the ledger: their feed is disputes opened and decided. */
function disputeMoves(cases: Case[], role: UserRole): Movement[] {
  return cases
    .flatMap(({ view: v, contract: c, milestone: m }) => {
      const base = { milestone: m.title, milestoneId: m.id, contract: c.title, contractId: c.id, who: counterparty(c, role), amount: formatInrShort(m.amountPaise) }
      const events: Movement[] = [{ ...base, key: `o-${v.id}`, kind: 'disputed', at: v.openedAt, detail: `Opened by ${v.openedByName}` }]
      if (v.status === 'RESOLVED' && v.resolvedAt) {
        const released = v.resolution === 'RELEASE'
        events.push({ ...base, key: `r-${v.id}`, kind: released ? 'released' : 'refunded', at: v.resolvedAt, detail: `Decided for ${released ? c.freelancerName : c.clientName}` })
      }
      return events
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

export function useMovements(data: WorkspaceData, role: UserRole, version: Date | null, filter: MoveFilter, limit: number) {
  const viaLedger = !!data.ledger
  const { cases, error } = useCases(viaLedger ? undefined : data.contracts, version)
  const all = viaLedger ? ledgerMoves(data, role) : disputeMoves(cases ?? [], role)
  return {
    viaLedger,
    loading: !viaLedger && !cases && !error,
    any: all.length > 0,
    rows: all.filter((r) => filter === 'all' || r.kind === filter).slice(0, limit),
    title: viaLedger ? 'Transaction log' : 'Recent disputes',
    link: viaLedger ? { to: '/payments', label: 'All transactions' } : { to: '/disputes', label: 'Disputes centre' },
    empty: viaLedger ? 'No money has moved yet. Locked milestones show up here.' : error ? 'We could not load past disputes. Open the Disputes centre to try again.' : 'No disputes have been opened.',
  }
}
