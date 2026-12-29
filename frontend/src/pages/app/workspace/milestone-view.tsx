/*
 * What the Contracts page says and offers for a milestone: the buttons each role gets, which milestone
 * leads, and the one-line status texts. View logic only; no JSX beyond the confirm copy.
 */
import {
  api,
  firstName,
  formatInrShort,
  formatWhen,
  type ContractDetail,
  type MilestoneResponse,
  type MilestoneStatus,
  type SessionUser,
} from '@/lib/api'
import { canReclaimNow, isOverdue, nextCue, reclaimOpensAt, TERMINAL } from '@/lib/domain'
import { autoReleaseText } from '../overview/model'
import type { ActionRequest } from './actions'

/* ================================================================ which buttons for whom */

export interface MilestoneButton {
  key: string
  label: string
  /** primary: the one solid button; outline: a real alternative; quiet: text only. */
  rank: 'primary' | 'outline' | 'quiet'
  tone?: 'release'
  request?: ActionRequest
  disabledReason?: string
}

/** Same rules as the server's transitions, per role; the server still decides. */
export function milestoneButtons(contract: ContractDetail, m: MilestoneResponse, user: SessionUser): MilestoneButton[] {
  const role = user.role
  const isClient = role === 'CLIENT' && contract.clientId === user.id
  const isFreelancer = role === 'FREELANCER' && contract.freelancerId === user.id
  const freelancer = firstName(contract.freelancerName)
  const out: MilestoneButton[] = []
  const amount = formatInrShort(m.amountPaise)
  const disputeOpen = m.latestDisputeStatus === 'OPEN'

  if (isClient && m.status === 'PENDING_FUNDING') {
    out.push({
      key: 'fund',
      label: `Lock ${amount}`,
      rank: 'primary',
      disabledReason: contract.status !== 'ACTIVE' ? `${freelancer} has to accept the contract first.` : undefined,
      request: {
        kind: 'confirm',
        spec: {
          title: 'Lock funds in escrow?',
          description: (
            <>
              {formatInrShort(m.amountPaise)} moves from the payment gateway into this milestone’s own escrow account. {freelancer} sees it as <strong>Funded</strong> and can start work. You get
              it back only through a refund, a reclaim or an arbitrator.
            </>
          ),
          amountPaise: m.amountPaise,
          confirmLabel: `Lock ${amount}`,
          run: (key) => api.milestones.fund(m.id, key),
          checkout: { milestoneId: m.id, title: m.title },
          receipt: { kind: 'FUND', milestoneId: m.id, title: m.title },
          successTitle: 'Funds locked in escrow',
          successBody: `${freelancer} can start on “${m.title}”.`,
        },
      },
    })
    out.push({
      key: 'cancel',
      label: 'Cancel',
      rank: 'quiet',
      request: {
        kind: 'confirm',
        spec: {
          title: 'Cancel this milestone?',
          description: `“${m.title}” is removed from the plan. No money has moved, so nothing is refunded. This cannot be undone.`,
          confirmLabel: 'Cancel milestone',
          tone: 'destructive',
          run: (key) => api.milestones.cancel(m.id, key),
          successTitle: 'Milestone cancelled',
        },
      },
    })
  }

  if (isFreelancer && m.status === 'FUNDED') {
    out.push({ key: 'upload', label: m.revisionCount > 0 ? 'Submit revised work' : 'Submit deliverable', rank: 'primary', request: { kind: 'upload', contract, milestone: m } })
  }

  if (isClient && m.status === 'SUBMITTED') {
    out.push({
      key: 'approve',
      label: `Approve & release ${amount}`,
      rank: 'primary',
      tone: 'release',
      request: {
        kind: 'confirm',
        spec: {
          title: `Release ${amount} to ${freelancer}?`,
          description: (
            <>
              You’re confirming that “{m.title}” is done. The escrow pays {contract.freelancerName}’s wallet straight away. <strong>This can’t be reversed.</strong>
            </>
          ),
          amountPaise: m.amountPaise,
          confirmLabel: `Hold to release ${amount}`,
          tone: 'success',
          hold: true,
          receipt: { kind: 'RELEASE', milestoneId: m.id, title: m.title },
          run: (key) => api.milestones.approve(m.id, key),
          successTitle: `Released to ${freelancer}`,
          successBody: 'The milestone is closed and the receipt is ready.',
        },
      },
    })
    out.push({
      key: 'changes',
      label: 'Request changes',
      rank: 'quiet',
      disabledReason: m.revisionCount >= 2 ? 'You have used both change requests. Approve or open a dispute.' : undefined,
      request: {
        kind: 'confirm',
        spec: {
          title: 'Ask for changes?',
          description: `The money stays locked and “${m.title}” goes back to ${freelancer} to revise. This uses change request ${m.revisionCount + 1} of 2.`,
          confirmLabel: 'Request changes',
          run: (key) => api.milestones.requestChanges(m.id, key),
          successTitle: 'Changes requested',
          successBody: `${freelancer} will upload a revised version.`,
        },
      },
    })
  }

  if (isClient && m.status === 'FUNDED') {
    const reclaimable = canReclaimNow(m)
    out.push({
      key: 'reclaim',
      label: 'Reclaim escrow',
      rank: 'outline',
      disabledReason: reclaimable ? undefined : `Available ${formatWhen(reclaimOpensAt(m))}, 48 hours after the due date, if nothing is delivered.`,
      request: {
        kind: 'confirm',
        spec: {
          title: `Reclaim ${amount}?`,
          description: `Nothing was delivered within 48 hours of the due date. The escrow refunds ${formatInrShort(m.amountPaise)} to your wallet and the milestone closes.`,
          amountPaise: m.amountPaise,
          confirmLabel: 'Reclaim to my wallet',
          tone: 'destructive',
          receipt: { kind: 'REFUND', milestoneId: m.id, title: m.title },
          run: (key) => api.milestones.reclaim(m.id, key),
          successTitle: 'Escrow reclaimed',
          successBody: 'The amount is back in your wallet.',
        },
      },
    })
  }

  if ((isClient || isFreelancer) && (m.status === 'FUNDED' || m.status === 'SUBMITTED') && !disputeOpen) {
    out.push({ key: 'dispute', label: 'Open dispute', rank: 'quiet', request: { kind: 'dispute', contract, milestone: m } })
  }

  if (role === 'ARBITRATOR' && m.status === 'DISPUTED') {
    out.push({ key: 'resolve', label: 'Decide dispute', rank: 'primary', request: { kind: 'resolve', contract, milestone: m } })
  }

  if (m.latestDeliverableId) {
    out.push({ key: 'deliverable', label: 'Deliverable', rank: 'quiet', request: { kind: 'deliverable', contract, milestone: m } })
  }
  if (m.latestDisputeStatus) {
    out.push({ key: 'disputes', label: 'Case timeline', rank: 'quiet', request: { kind: 'disputes', contract, milestone: m } })
  }
  if ((m.status === 'RELEASED' || m.status === 'REFUNDED') && role !== 'ARBITRATOR') {
    out.push({ key: 'receipt', label: 'Receipt', rank: 'quiet', request: { kind: 'receipt', contract, milestone: m } })
  }

  return out
}

/* ================================================================ which milestone leads */

const ATTENTION: MilestoneStatus[] = ['SUBMITTED', 'DISPUTED', 'FUNDED', 'PENDING_FUNDING']
const ORDER: Record<SessionUser['role'], MilestoneStatus[]> = {
  CLIENT: ATTENTION,
  // Funded work is the freelancer's to deliver; a submitted one waits on the client.
  FREELANCER: ['FUNDED', 'DISPUTED', 'SUBMITTED', 'PENDING_FUNDING'],
  ARBITRATOR: ['DISPUTED', 'SUBMITTED', 'FUNDED', 'PENDING_FUNDING'],
  ADMIN: ['DISPUTED', 'SUBMITTED', 'FUNDED', 'PENDING_FUNDING'],
}

/** The single open milestone that matters most to this role; null once everything is settled. */
export function leadMilestone(c: ContractDetail, user: SessionUser): MilestoneResponse | null {
  const order = ORDER[user.role]
  const open = c.milestones.filter((m) => !TERMINAL.has(m.status))
  return open.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.seq - b.seq)[0] ?? null
}

/* ================================================================ texts */

const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
export const shortDate = (iso: string) => dayMonth.format(new Date(iso))

export function dueText(m: MilestoneResponse): string {
  const late = !TERMINAL.has(m.status) && new Date(m.dueAt).getTime() < Date.now()
  return `${late ? 'Was due' : 'Due'} ${shortDate(m.dueAt)}`
}

export interface RowStatus {
  word: string
  detail?: string
  /** Amber text: a dispute or a missed date. */
  alert?: boolean
}

/** The line under a milestone's title: "Submitted · Auto-releases in 4d 19h". */
export function rowStatus(m: MilestoneResponse, c: ContractDetail, user: SessionUser): RowStatus {
  switch (m.status) {
    case 'PENDING_FUNDING':
      return { word: 'Awaiting funds' }
    case 'FUNDED':
      return isOverdue(m) ? { word: 'Overdue', detail: dueText(m), alert: true } : { word: 'In progress', detail: dueText(m) }
    case 'SUBMITTED':
      return { word: 'Submitted', detail: autoReleaseText(m) ?? undefined }
    case 'DISPUTED':
      return { word: 'Disputed', detail: 'In arbitration', alert: true }
    case 'RELEASED':
      return { word: 'Released', detail: user.role === 'FREELANCER' ? 'Paid to you' : `Paid to ${firstName(c.freelancerName)}` }
    case 'REFUNDED':
      return { word: 'Refunded', detail: user.role === 'CLIENT' ? 'Returned to you' : `Returned to ${firstName(c.clientName)}` }
    case 'CANCELLED':
      return { word: 'Cancelled' }
  }
}

/** What a contract is waiting for, for its row in the list: "Review needed". */
export function contractCue(c: ContractDetail, user: SessionUser): { text: string; alert: boolean } | null {
  if (c.status === 'DRAFT') return user.role === 'FREELANCER' ? { text: 'Accept to start', alert: false } : null
  const m = leadMilestone(c, user)
  if (!m) return null
  const isClient = user.role === 'CLIENT'
  switch (m.status) {
    case 'SUBMITTED':
      return { text: isClient ? 'Review needed' : 'In review', alert: false }
    case 'DISPUTED':
      return { text: user.role === 'ARBITRATOR' ? 'Decision needed' : 'In dispute', alert: true }
    case 'FUNDED':
      if (isClient && canReclaimNow(m)) return { text: 'Reclaim available', alert: true }
      return isOverdue(m) ? { text: 'Overdue', alert: true } : { text: user.role === 'FREELANCER' ? 'Delivery due' : 'In progress', alert: false }
    default:
      return { text: isClient ? 'Funding needed' : 'Awaiting funds', alert: false }
  }
}

/** The one status sentence under the breakdown: "Next: Logo and brand guidelines — waiting for your review". */
export function contractNote(c: ContractDetail, user: SessionUser): { lead: string; title: string; state: string } | null {
  const m = leadMilestone(c, user)
  if (!m) return null
  const isClient = user.role === 'CLIENT'
  const isFreelancer = user.role === 'FREELANCER'
  const client = firstName(c.clientName)
  const freelancer = firstName(c.freelancerName)
  const say = (state: string, lead = 'Next') => ({ lead, title: m.title, state })
  if (c.status === 'DRAFT') return say(isFreelancer ? 'waiting for you to accept the contract' : `waiting for ${freelancer} to accept the contract`)
  switch (m.status) {
    case 'SUBMITTED':
      return say(isClient ? 'waiting for your review' : `waiting for ${client}’s review`)
    case 'DISPUTED':
      return say(user.role === 'ARBITRATOR' ? 'waiting for your decision' : 'in arbitration', 'Disputed')
    case 'FUNDED':
      if (isOverdue(m)) return say(`was due ${shortDate(m.dueAt)}, nothing delivered yet`)
      return say(isFreelancer ? `yours to deliver by ${shortDate(m.dueAt)}` : `${freelancer} is working on it, due ${shortDate(m.dueAt)}`)
    default:
      return say(isClient ? 'waiting for your funding' : `waiting for ${client} to lock the funds`)
  }
}

/** At most one quiet line beside the buttons: why something is unavailable, or whom this waits on. */
export function hintFor(m: MilestoneResponse, c: ContractDetail, user: SessionUser, buttons: MilestoneButton[]): string | null {
  if (m.status === 'FUNDED' && isOverdue(m)) return nextCue(m, c, user.role)
  const blocked = buttons.find((b) => b.disabledReason)?.disabledReason
  if (blocked) return blocked
  if (m.status === 'DISPUTED') return user.role === 'ARBITRATOR' ? null : nextCue(m, c, user.role)
  if (m.status === 'PENDING_FUNDING') return user.role === 'FREELANCER' ? nextCue(m, c, user.role) : null
  return null
}
