/*
 * Plain-language view helpers for escrow states. No business rules: the server decides every
 * transition; these only describe what the user sees and which buttons to offer.
 */
import {
  formatCountdown,
  formatWhen,
  firstName,
  type AccountType,
  type ContractDetail,
  type LedgerTxType,
  type MilestoneResponse,
  type MilestoneStatus,
  type UserRole,
} from '@/lib/api'

export type Tone = 'neutral' | 'info' | 'primary' | 'warning' | 'success' | 'danger'

export const STATUS_TONE: Record<string, Tone> = {
  DRAFT: 'neutral',
  ACTIVE: 'primary',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
  PENDING_FUNDING: 'neutral',
  FUNDED: 'primary',
  SUBMITTED: 'info',
  DISPUTED: 'warning',
  RELEASED: 'success',
  REFUNDED: 'danger',
  OPEN: 'warning',
  RESOLVED: 'success',
}

export const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground ring-border',
  info: 'bg-sky-50 text-sky-700 ring-sky-200',
  primary: 'bg-accent text-accent-foreground ring-primary/20',
  warning: 'bg-amber-50 text-amber-800 ring-amber-200',
  success: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  danger: 'bg-rose-50 text-rose-700 ring-rose-200',
}

export const TX_LABEL: Record<LedgerTxType, string> = {
  FUND: 'Locked in escrow',
  RELEASE: 'Released to freelancer',
  REFUND: 'Refunded to client',
}

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  EXTERNAL: 'Gateway',
  WALLET: 'Wallet',
  ESCROW: 'Escrow',
}

/** "APPROVE" → "Approved", "OPEN_DISPUTE" → "Opened a dispute": never a raw constant. */
const AUDIT_ACTION: Record<string, string> = {
  CREATE_CONTRACT: 'Created the contract',
  ACCEPT_CONTRACT: 'Accepted the contract',
  ADD_MILESTONE: 'Added a milestone',
  FUND: 'Locked funds in escrow',
  CANCEL: 'Cancelled the milestone',
  SUBMIT: 'Uploaded a deliverable',
  APPROVE: 'Approved and released payment',
  REQUEST_CHANGES: 'Asked for changes',
  RECLAIM: 'Reclaimed the escrow',
  OPEN_DISPUTE: 'Opened a dispute',
  RESOLVE_DISPUTE: 'Decided the dispute',
  AUTO_RELEASE: 'Auto-released after the review window',
  DEMO_EXPIRE: 'Deadline moved forward (demo)',
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION[action] ?? action.toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
}

export const TERMINAL: ReadonlySet<MilestoneStatus> = new Set(['RELEASED', 'REFUNDED', 'CANCELLED'])
export const LOCKED: ReadonlySet<MilestoneStatus> = new Set(['FUNDED', 'SUBMITTED', 'DISPUTED'])

export const RECLAIM_GRACE_MS = 48 * 3_600_000

export function reclaimOpensAt(m: MilestoneResponse): Date {
  return new Date(new Date(m.dueAt).getTime() + RECLAIM_GRACE_MS)
}

export function canReclaimNow(m: MilestoneResponse, now = Date.now()): boolean {
  return m.status === 'FUNDED' && now > reclaimOpensAt(m).getTime()
}

/** Where a contract stands, counting money that can still be released. Refunds and cancellations are not progress owed. */
export function contractProgress(contract: ContractDetail) {
  const live = contract.milestones.filter((m) => m.status !== 'CANCELLED')
  const sum = (rows: MilestoneResponse[]) => rows.reduce((s, m) => s + m.amountPaise, 0)
  const released = sum(live.filter((m) => m.status === 'RELEASED'))
  const refunded = sum(live.filter((m) => m.status === 'REFUNDED'))
  const total = sum(live)
  const payable = total - refunded
  const pct = payable > 0 ? (released / payable) * 100 : 0
  // Never round a real payment down to "0%", nor unfinished work up to "100%".
  const label = pct > 0 && pct < 1 ? '<1%' : pct > 99 && pct < 100 ? '>99%' : `${Math.round(pct)}%`
  return { total, released, refunded, payable, pct, label, closed: live.filter((m) => TERMINAL.has(m.status)).length, count: live.length }
}

/** Funded, nothing delivered, and the agreed date has gone by. */
export function isOverdue(m: MilestoneResponse, now = Date.now()): boolean {
  return m.status === 'FUNDED' && now > new Date(m.dueAt).getTime()
}

/** formatWhen for the middle of a sentence: "yesterday, 4:10 pm", "13 Dec, 6:00 pm". */
function whenInline(value: string | Date, now: Date): string {
  return formatWhen(value, now).replace(/^(Today|Yesterday|Tomorrow)/, (w) => w.toLowerCase())
}

/* ---------------------------------------------------------------- stepper */

export type StepState = 'done' | 'current' | 'upcoming' | 'branch'

export interface Step {
  key: string
  label: string
  state: StepState
  tone?: Tone
}

/**
 * Four-step happy path Pending → Funded → Submitted → Released, with a branch cap that replaces the
 * tail when a milestone leaves it (Disputed, Refunded, Cancelled).
 */
export function milestoneSteps(status: MilestoneStatus): Step[] {
  const order: MilestoneStatus[] = ['PENDING_FUNDING', 'FUNDED', 'SUBMITTED', 'RELEASED']
  const labels = ['Pending', 'Funded', 'Submitted', 'Released']
  const make = (reached: number, current: number): Step[] =>
    order.map((key, i) => ({
      key,
      label: labels[i],
      state: i < reached ? 'done' : i === current ? 'current' : 'upcoming',
    }))

  switch (status) {
    case 'PENDING_FUNDING':
      return make(0, 0)
    case 'FUNDED':
      return make(1, 1)
    case 'SUBMITTED':
      return make(2, 2)
    case 'RELEASED':
      return make(4, -1).map((s) => ({ ...s, state: 'done' as const, tone: 'success' as const }))
    case 'DISPUTED':
      return [...make(3, -1).slice(0, 3), { key: 'DISPUTED', label: 'Disputed', state: 'branch', tone: 'warning' }]
    case 'REFUNDED':
      return [...make(2, -1).slice(0, 2), { key: 'REFUNDED', label: 'Refunded', state: 'branch', tone: 'danger' }]
    case 'CANCELLED':
      return [...make(1, -1).slice(0, 1), { key: 'CANCELLED', label: 'Cancelled', state: 'branch', tone: 'neutral' }]
  }
}

/* ---------------------------------------------------------------- what happens next */

export function nextCue(m: MilestoneResponse, contract: ContractDetail, role: UserRole, now = new Date()): string {
  const client = firstName(contract.clientName)
  const freelancer = firstName(contract.freelancerName)
  const isClient = role === 'CLIENT'
  const isFreelancer = role === 'FREELANCER'

  switch (m.status) {
    case 'PENDING_FUNDING':
      if (contract.status === 'DRAFT')
        return isFreelancer
          ? 'Accept the contract first. Then the client can lock this amount in escrow.'
          : `${freelancer} has to accept the contract before this can be funded.`
      return isClient
        ? `Lock the funds so ${freelancer} can start. The money waits in escrow, not with anyone.`
        : `Waiting for ${client} to lock the funds. Don’t start until it shows Funded.`
    case 'FUNDED': {
      const due = whenInline(m.dueAt, now)
      if (isOverdue(m, now.getTime())) {
        const reclaimable = canReclaimNow(m, now.getTime())
        const opens = whenInline(reclaimOpensAt(m), now)
        if (isFreelancer) return `This was due ${due}. Upload now: the client can reclaim the money ${reclaimable ? 'at any time' : `from ${opens}`}.`
        if (isClient)
          return reclaimable
            ? `This was due ${due} and nothing has arrived. You can reclaim the money now.`
            : `This was due ${due} and nothing has arrived yet. You can reclaim the money from ${opens}.`
        return `This was due ${due} and ${freelancer} hasn’t delivered yet. ${client} can reclaim the money ${reclaimable ? 'now' : `from ${opens}`}.`
      }
      if (isFreelancer) return `The money is safe in escrow. Upload your work before ${due}.`
      if (isClient) return `${freelancer} is working on it. Due ${due}. If nothing arrives, you can reclaim 48 hours after that.`
      return `Funds are locked. Waiting for ${freelancer} to deliver, due ${due}.`
    }
    case 'SUBMITTED': {
      const left = formatCountdown(m.reviewDeadline, now)
      if (isClient) return `Review the deliverable and approve or ask for changes. ${left}, then it releases automatically.`
      if (isFreelancer) return `${client} is reviewing your work. If they do nothing, payment releases automatically (${left.toLowerCase()}).`
      return `In review. Auto-release ${left.toLowerCase()}.`
    }
    case 'DISPUTED':
      return role === 'ARBITRATOR'
        ? 'Read both sides and the deliverable, then release to the freelancer or refund the client.'
        : 'An arbitrator is reviewing this. The money stays locked until they decide.'
    case 'RELEASED':
      return isFreelancer ? 'Paid. The amount is in your wallet.' : `Paid to ${freelancer}. This milestone is closed.`
    case 'REFUNDED':
      return isClient ? 'Refunded to your wallet. This milestone is closed.' : `Refunded to ${client}. This milestone is closed.`
    case 'CANCELLED':
      return 'Cancelled before any money moved.'
  }
}

/* ---------------------------------------------------------------- small format helpers */

export function formatBytes(bytes: number | null | undefined): string {
  const b = Number(bytes ?? 0)
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${(b / 1024 / 1024).toFixed(2)} MB`
}

/** "logo.fig" → "FIG file". Never a MIME type; odd or missing extensions fall back to "File". */
export function fileKind(name: string | null | undefined): string {
  const ext = /\.([a-z0-9]{1,5})$/i.exec(String(name ?? ''))?.[1]
  return ext ? `${ext.toUpperCase()} file` : 'File'
}

export function initials(name: string | null | undefined): string {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '·'
}

export function greeting(now = new Date()): string {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/**
 * The name to greet someone by. People get their first name; the platform account is greeted by
 * its role ("Admin"), never by the first word of "Platform Admin".
 */
export function greetingName(fullName: string, role: UserRole): string {
  if (role === 'ADMIN') return 'Admin'
  const first = fullName.trim().split(/\s+/)[0]
  return displayName(first || fullName)
}

/**
 * A name as people write it: "KSHITIJ PILANKAR" and "kshitij pilankar" become "Kshitij Pilankar".
 * Words already in mixed case ("McDonald", "DeSouza") are left as typed. Hyphen and apostrophe parts
 * are capitalised separately ("O'NEIL-SMITH" → "O'Neil-Smith").
 */
export function displayName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (word !== word.toUpperCase() && word !== word.toLowerCase()) return word
      return word.toLowerCase().replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase())
    })
    .join(' ')
}

/**
 * An opaque receipt reference that is not a database id: a short FNV-1a hash of the milestone's
 * immutable facts, grouped for reading aloud.
 */
export function receiptReference(parts: ReadonlyArray<string | number | null | undefined>): string {
  let h = 0x811c9dc5
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  const code = h.toString(36).toUpperCase().padStart(7, '0')
  return `ESC-${code.slice(0, 4)}-${code.slice(4)}`
}
