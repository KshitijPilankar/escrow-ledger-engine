/*
 * "Needs your action": which milestones are waiting on the signed-in user, most urgent first.
 * View logic only; the server still decides whether each action is allowed.
 */
import { formatCountdown, formatInrShort, formatWhen, type ContractDetail, type MilestoneResponse, type SessionUser } from '@/lib/api'
import { canReclaimNow, isOverdue } from '@/lib/domain'

export interface AttentionItem {
  key: string
  contract: ContractDetail
  milestone: MilestoneResponse | null
  verb: string
  detail: string
  /** Lower is more urgent (epoch ms of the relevant deadline). */
  urgency: number
  /** Where the item opens. */
  to: '/contracts' | '/disputes'
  tone: 'primary' | 'warning' | 'success' | 'neutral'
}

const FAR = Number.MAX_SAFE_INTEGER

export function attentionItems(user: SessionUser, contracts: ContractDetail[]): AttentionItem[] {
  const out: AttentionItem[] = []
  const role = user.role
  for (const c of contracts) {
    const isClient = role === 'CLIENT' && c.clientId === user.id
    const isFreelancer = role === 'FREELANCER' && c.freelancerId === user.id

    if (isFreelancer && c.status === 'DRAFT') {
      out.push({ key: `accept-${c.id}`, contract: c, milestone: null, verb: 'Accept contract', detail: `${c.clientName} invited you`, urgency: new Date(c.createdAt).getTime(), to: '/contracts', tone: 'primary' })
    }

    for (const m of c.milestones) {
      const amount = formatInrShort(m.amountPaise)
      const review = m.reviewDeadline ? new Date(m.reviewDeadline).getTime() : FAR
      const due = new Date(m.dueAt).getTime()
      if (isClient && m.status === 'SUBMITTED')
        out.push({ key: `review-${m.id}`, contract: c, milestone: m, verb: `Review & release ${amount}`, detail: formatCountdown(m.reviewDeadline), urgency: review, to: '/contracts', tone: 'success' })
      else if (isClient && m.status === 'PENDING_FUNDING' && c.status === 'ACTIVE')
        out.push({ key: `fund-${m.id}`, contract: c, milestone: m, verb: `Lock ${amount}`, detail: `Due ${formatWhen(m.dueAt)}`, urgency: due, to: '/contracts', tone: 'primary' })
      else if (isClient && canReclaimNow(m))
        out.push({ key: `reclaim-${m.id}`, contract: c, milestone: m, verb: `Reclaim ${amount}`, detail: 'Nothing delivered 48 h after due', urgency: due, to: '/contracts', tone: 'warning' })
      else if (isFreelancer && m.status === 'FUNDED')
        out.push({ key: `deliver-${m.id}`, contract: c, milestone: m, verb: m.revisionCount > 0 ? 'Upload revised work' : 'Upload deliverable', detail: `${isOverdue(m) ? 'Was due' : 'Due'} ${formatWhen(m.dueAt)}`, urgency: due, to: '/contracts', tone: 'primary' })
      else if (m.status === 'DISPUTED' && (role === 'ARBITRATOR' || role === 'ADMIN'))
        out.push({ key: `dispute-${m.id}`, contract: c, milestone: m, verb: role === 'ARBITRATOR' ? `Decide dispute · ${amount}` : `Dispute open · ${amount}`, detail: `${c.clientName} vs ${c.freelancerName}`, urgency: new Date(m.createdAt).getTime(), to: '/disputes', tone: 'warning' })
      else if (role === 'ADMIN' && m.status === 'SUBMITTED' && review - Date.now() < 24 * 3_600_000)
        out.push({ key: `auto-${m.id}`, contract: c, milestone: m, verb: `Auto-release soon · ${amount}`, detail: formatCountdown(m.reviewDeadline), urgency: review, to: '/contracts', tone: 'neutral' })
      else if (isFreelancer && m.status === 'DISPUTED')
        out.push({ key: `wait-${m.id}`, contract: c, milestone: m, verb: 'Dispute in arbitration', detail: amount + ' stays locked', urgency: FAR - 1, to: '/disputes', tone: 'warning' })
      else if (isClient && m.status === 'DISPUTED')
        out.push({ key: `wait-${m.id}`, contract: c, milestone: m, verb: 'Dispute in arbitration', detail: amount + ' stays locked', urgency: FAR - 1, to: '/disputes', tone: 'warning' })
    }
  }
  return out.sort((a, b) => a.urgency - b.urgency)
}
