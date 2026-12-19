import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BadgeCheck,
  CalendarClock,
  ChevronDown,
  FileSearch,
  FileText,
  Handshake,
  History,
  Lightbulb,
  Lock,
  MessageCircle,
  Plus,
  Receipt,
  RotateCcw,
  Scale,
  Search,
  Undo2,
  Upload,
  X,
} from 'lucide-react'
import { cn } from 'cn'
import { MilestoneStepper } from '@/components/stepper'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  api,
  firstName,
  formatCountdown,
  formatInr,
  formatInrShort,
  formatRelative,
  formatWhen,
  formatWhenFull,
  type ContractDetail,
  type MilestoneResponse,
  type SessionUser,
} from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { canReclaimNow, contractProgress, isOverdue, nextCue, reclaimOpensAt, TERMINAL } from '@/lib/domain'
import { useActions, type ActionRequest } from './actions'

/* ================================================================ which buttons for whom */

interface MilestoneButton {
  key: string
  label: string
  icon: typeof Lock
  variant: 'default' | 'outline' | 'ghost' | 'destructive' | 'success' | 'warning'
  request?: ActionRequest
  disabledReason?: string
}

function milestoneButtons(contract: ContractDetail, m: MilestoneResponse, user: SessionUser): MilestoneButton[] {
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
      icon: Lock,
      variant: 'default',
      disabledReason: contract.status !== 'ACTIVE' ? `${freelancer} has to accept the contract first.` : undefined,
      request: {
        kind: 'confirm',
        spec: {
          title: 'Lock funds in escrow?',
          description: (
            <>
              {formatInr(m.amountPaise)} moves from the payment gateway into this milestone’s own escrow account. {freelancer} sees it as <strong>Funded</strong> and can start work. You get
              it back only through a refund, a reclaim or an arbitrator.
            </>
          ),
          amountPaise: m.amountPaise,
          confirmLabel: `Lock ${amount}`,
          run: (key) => api.milestones.fund(m.id, key),
          successTitle: 'Funds locked in escrow',
          successBody: `${freelancer} can start on “${m.title}”.`,
        },
      },
    })
    out.push({
      key: 'cancel',
      label: 'Cancel',
      icon: X,
      variant: 'ghost',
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
    out.push({ key: 'upload', label: m.revisionCount > 0 ? 'Upload revised work' : 'Upload deliverable', icon: Upload, variant: 'default', request: { kind: 'upload', contract, milestone: m } })
  }

  if (isClient && m.status === 'SUBMITTED') {
    out.push({
      key: 'approve',
      label: `Approve & release ${amount}`,
      icon: BadgeCheck,
      variant: 'success',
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
          confirmLabel: `Approve & release`,
          tone: 'success',
          celebrate: true,
          run: (key) => api.milestones.approve(m.id, key),
          successTitle: `Released to ${freelancer}`,
          successBody: 'The milestone is closed and the receipt is ready.',
        },
      },
    })
    out.push({
      key: 'changes',
      label: 'Request changes',
      icon: RotateCcw,
      variant: 'outline',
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
      icon: Undo2,
      variant: 'outline',
      disabledReason: reclaimable ? undefined : `Available ${formatWhen(reclaimOpensAt(m))}, 48 hours after the due date, if nothing is delivered.`,
      request: {
        kind: 'confirm',
        spec: {
          title: `Reclaim ${amount}?`,
          description: `Nothing was delivered within 48 hours of the due date. The escrow refunds ${formatInr(m.amountPaise)} to your wallet and the milestone closes.`,
          amountPaise: m.amountPaise,
          confirmLabel: 'Reclaim to my wallet',
          tone: 'destructive',
          run: (key) => api.milestones.reclaim(m.id, key),
          successTitle: 'Escrow reclaimed',
          successBody: 'The amount is back in your wallet.',
        },
      },
    })
  }

  if ((isClient || isFreelancer) && (m.status === 'FUNDED' || m.status === 'SUBMITTED') && !disputeOpen) {
    out.push({ key: 'dispute', label: 'Open dispute', icon: Scale, variant: 'ghost', request: { kind: 'dispute', contract, milestone: m } })
  }

  if (role === 'ARBITRATOR' && m.status === 'DISPUTED') {
    out.push({ key: 'resolve', label: 'Decide dispute', icon: Scale, variant: 'warning', request: { kind: 'resolve', contract, milestone: m } })
  }

  if (m.latestDeliverableId) {
    out.push({ key: 'deliverable', label: 'Deliverable', icon: FileSearch, variant: 'ghost', request: { kind: 'deliverable', contract, milestone: m } })
  }
  if (m.latestDisputeStatus) {
    out.push({ key: 'disputes', label: 'Dispute history', icon: History, variant: 'ghost', request: { kind: 'disputes', contract, milestone: m } })
  }
  if ((m.status === 'RELEASED' || m.status === 'REFUNDED') && role !== 'ARBITRATOR') {
    out.push({ key: 'receipt', label: 'Receipt', icon: Receipt, variant: 'ghost', request: { kind: 'receipt', contract, milestone: m } })
  }

  return out
}

const VARIANT_CLASS: Record<MilestoneButton['variant'], string> = {
  default: '',
  outline: '',
  ghost: '',
  destructive: '',
  success: '',
  warning: 'bg-amber-400 text-amber-950 hover:bg-amber-300',
}

function ActionButton({ b, iconOnlyOnPhone = false }: { b: MilestoneButton; iconOnlyOnPhone?: boolean }) {
  const { open } = useActions()
  const variant = b.variant === 'warning' ? 'default' : b.variant
  const button = (
    <Button
      variant={variant}
      size="sm"
      className={cn('h-8 rounded-lg', VARIANT_CLASS[b.variant])}
      disabled={!!b.disabledReason}
      onClick={() => b.request && open(b.request)}
      aria-label={iconOnlyOnPhone ? b.label : undefined}
    >
      <b.icon aria-hidden /> <span className={cn(iconOnlyOnPhone && 'max-sm:hidden')}>{b.label}</span>
    </Button>
  )
  if (!b.disabledReason) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{b.disabledReason}</TooltipContent>
    </Tooltip>
  )
}

/* ================================================================ milestone card */

interface MilestoneProps {
  contract: ContractDetail
  m: MilestoneResponse
  user: SessionUser
  highlight: boolean
}

/** Released, refunded and cancelled milestones fold to one row so the open work leads the page. */
function MilestoneItem(props: MilestoneProps) {
  const ref = useRef<HTMLLIElement>(null)
  const { highlight, m } = props

  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlight])

  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn('rounded-2xl border bg-card shadow-xs transition-shadow', highlight && 'ring-2 ring-primary/50')}
    >
      {TERMINAL.has(m.status) ? <FinishedMilestone {...props} /> : <OpenMilestone {...props} />}
    </motion.li>
  )
}

function SeqBadge({ seq }: { seq: number }) {
  return <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted font-heading text-sm font-medium text-muted-foreground">{seq}</span>
}

function DeliverableLine({ m }: { m: MilestoneResponse }) {
  if (!m.latestDeliverableName) return null
  return (
    <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
      <FileText className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate font-medium text-foreground">{m.latestDeliverableName}</span>
      <span className="shrink-0">· {formatRelative(m.latestDeliverableUploadedAt)}</span>
    </p>
  )
}

function FinishedMilestone({ contract, m, user, highlight }: MilestoneProps) {
  const [open, setOpen] = useState(false)
  // Arriving here from search or another page means the details are wanted.
  useEffect(() => {
    if (highlight) setOpen(true)
  }, [highlight])
  const buttons = milestoneButtons(contract, m, user)
  const receipt = buttons.find((b) => b.key === 'receipt')
  const rest = buttons.filter((b) => b.key !== 'receipt')
  const detailsId = `milestone-${m.id}-details`

  return (
    <>
      <div className="flex items-center gap-1 pr-2 sm:pr-3">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={detailsId}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:pl-5"
        >
          <SeqBadge seq={m.seq} />
          {/* One line from `sm` up; on a phone the name keeps the full width and the facts sit under it. */}
          <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <span className={cn('min-w-0 text-[15px] font-medium sm:truncate', m.status === 'CANCELLED' && 'text-muted-foreground')}>{m.title}</span>
            <span className="flex items-center gap-3 sm:ml-auto">
              <StatusPill status={m.status} className="h-5" />
              <span className={cn('text-sm font-medium tabular sm:min-w-24 sm:text-right', m.status === 'CANCELLED' && 'text-muted-foreground line-through')}>{formatInr(m.amountPaise)}</span>
            </span>
          </span>
          <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-200', open && 'rotate-180')} aria-hidden />
        </button>
        {receipt && <ActionButton b={receipt} iconOnlyOnPhone />}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={detailsId} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
            <div className="px-4 pb-4 sm:pr-5 sm:pl-16">
              {m.description && <p className="text-sm text-muted-foreground">{m.description}</p>}
              <p className="mt-2 text-sm">{nextCue(m, contract, user.role)}</p>
              <p className="mt-2 text-xs text-muted-foreground" title={formatWhenFull(m.dueAt)}>
                Due date was {formatWhen(m.dueAt)}
                {m.revisionCount > 0 && ` · ${m.revisionCount} of 2 change requests used`}
              </p>
              <DeliverableLine m={m} />
              {rest.length > 0 && (
                <div className="mt-3 -ml-2.5 flex flex-wrap gap-1">
                  {rest.map((b) => (
                    <ActionButton key={b.key} b={b} />
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function OpenMilestone({ contract, m, user }: MilestoneProps) {
  const buttons = milestoneButtons(contract, m, user)
  const primary = buttons.filter((b) => !['deliverable', 'disputes'].includes(b.key))
  const secondary = buttons.filter((b) => ['deliverable', 'disputes'].includes(b.key))

  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-start gap-3 sm:gap-4">
        <SeqBadge seq={m.seq} />
        <div className="min-w-0 flex-1 pt-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 className="font-heading text-[15px] font-medium">{m.title}</h4>
            <StatusPill status={m.status} />
          </div>
          <p className="mt-1 font-heading text-lg font-medium tabular sm:hidden">{formatInr(m.amountPaise)}</p>
        </div>
        <p className="hidden pt-0.5 font-heading text-lg font-medium tabular sm:block">{formatInr(m.amountPaise)}</p>
      </div>
      {/* Full width on phones; lined up with the title once there is room. */}
      <div className="mt-1.5 sm:pl-12">
        {m.description && <p className="text-sm text-muted-foreground">{m.description}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1" title={formatWhenFull(m.dueAt)}>
            <CalendarClock className="size-3.5" aria-hidden /> {isOverdue(m) ? 'Was due' : 'Due'} {formatWhen(m.dueAt)}
          </span>
          {m.status === 'SUBMITTED' && m.reviewDeadline && (
            <span className="inline-flex items-center gap-1 font-medium text-sky-700" title={formatWhenFull(m.reviewDeadline)}>
              Auto-release · {formatCountdown(m.reviewDeadline)}
            </span>
          )}
          {m.revisionCount > 0 && <span>{m.revisionCount} of 2 change requests used</span>}
        </p>
      </div>

      <MilestoneStepper status={m.status} className="mt-5 px-1" />

      <div className="mt-4 flex gap-2.5 rounded-xl bg-accent/50 px-3 py-2.5 text-sm">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-foreground" aria-hidden />
        <p>
          <span className="font-semibold">What happens next? </span>
          <span className="text-foreground/80">{nextCue(m, contract, user.role)}</span>
        </p>
      </div>

      <DeliverableLine m={m} />

      {buttons.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
          {primary.map((b) => (
            <ActionButton key={b.key} b={b} />
          ))}
          <span className="flex flex-wrap gap-1 sm:ml-auto">
            {secondary.map((b) => (
              <ActionButton key={b.key} b={b} />
            ))}
          </span>
        </div>
      )}
    </div>
  )
}

/* ================================================================ contract detail */

function ContractDetailPanel({ contract, user, highlightMilestone }: { contract: ContractDetail; user: SessionUser; highlightMilestone: number | null }) {
  const { open } = useActions()
  const isClient = user.role === 'CLIENT' && contract.clientId === user.id
  const isFreelancer = user.role === 'FREELANCER' && contract.freelancerId === user.id
  const p = contractProgress(contract)
  const counterpart = isClient ? contract.freelancerName : isFreelancer ? contract.clientName : null

  return (
    <div className="min-w-0">
      <div className="rounded-2xl border bg-card p-5 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <div className="min-w-0 sm:flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-xl font-medium">{contract.title}</h3>
              <StatusPill status={contract.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {counterpart ? (
                <>
                  with <span className="font-medium text-foreground">{counterpart}</span>
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">{contract.clientName}</span> hired <span className="font-medium text-foreground">{contract.freelancerName}</span>
                </>
              )}{' '}
              · started {formatRelative(contract.createdAt)} · {contract.reviewWindowHours} h review window
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:shrink-0">
            {isFreelancer && contract.status === 'DRAFT' && (
              <Button
                size="sm"
                className="h-8"
                onClick={() =>
                  open({
                    kind: 'confirm',
                    spec: {
                      title: 'Accept this contract?',
                      description: `You agree to work with ${contract.clientName} on “${contract.title}”. They can then lock each milestone’s money in escrow. Don’t start a milestone until it shows Funded.`,
                      confirmLabel: 'Accept contract',
                      run: () => api.contracts.accept(contract.id),
                      successTitle: 'Contract accepted',
                      successBody: `${firstName(contract.clientName)} can now lock funds.`,
                    },
                  })
                }
              >
                <Handshake aria-hidden /> Accept contract
              </Button>
            )}
            {isClient && (contract.status === 'DRAFT' || contract.status === 'ACTIVE') && (
              <Button size="sm" variant="outline" className="h-8" onClick={() => open({ kind: 'add-milestone', contract })}>
                <Plus aria-hidden /> Add milestone
              </Button>
            )}
            {(isClient || isFreelancer) && (
              <Button size="sm" variant="outline" className="h-8" onClick={() => open({ kind: 'share', contract })}>
                <MessageCircle className="text-emerald-600" aria-hidden /> Share invite
              </Button>
            )}
          </div>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          <div>
            <p className="text-xs text-muted-foreground">Contract value</p>
            <p className="font-heading text-2xl font-medium tabular">{formatInr(p.total)}</p>
          </div>
          <div>
            <div className="flex justify-between gap-3 text-xs text-muted-foreground">
              <span>{p.payable > 0 || p.refunded === 0 ? `${formatInrShort(p.released)} released of ${formatInrShort(p.payable)}` : 'Everything was refunded'}</span>
              {(p.payable > 0 || p.refunded === 0) && <span className="tabular">{p.label}</span>}
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
              <motion.div className="h-full rounded-full bg-emerald-500" initial={false} animate={{ width: `${p.pct}%` }} style={{ minWidth: p.pct > 0 ? 6 : 0 }} transition={{ duration: 0.6 }} />
            </div>
            {p.count > 0 && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                {p.closed} of {p.count} milestone{p.count === 1 ? '' : 's'} closed
                {p.refunded > 0 && ` · ${formatInrShort(p.refunded)} refunded`}
              </p>
            )}
          </div>
        </div>
      </div>

      {contract.milestones.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed bg-card/60 p-8 text-center">
          <p className="font-heading font-medium">No milestones yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {isClient ? 'Split the project into deliverables, each with its own amount and due date.' : `${firstName(contract.clientName)} hasn’t added milestones yet.`}
          </p>
          {isClient && (
            <Button className="mt-4 h-9" onClick={() => open({ kind: 'add-milestone', contract })}>
              <Plus aria-hidden /> Add the first milestone
            </Button>
          )}
        </div>
      ) : (
        <ol className="mt-4 space-y-3">
          {contract.milestones.map((m) => (
            <MilestoneItem key={m.id} contract={contract} m={m} user={user} highlight={highlightMilestone === m.id} />
          ))}
        </ol>
      )}
    </div>
  )
}

/* ================================================================ list + detail */

function ContractListItem({ c, active, onSelect, user }: { c: ContractDetail; active: boolean; onSelect: () => void; user: SessionUser }) {
  const live = c.milestones.filter((m) => m.status !== 'CANCELLED')
  const total = live.reduce((s, m) => s + m.amountPaise, 0)
  const attention = c.milestones.some(
    (m) =>
      (user.role === 'CLIENT' && (m.status === 'SUBMITTED' || (m.status === 'PENDING_FUNDING' && c.status === 'ACTIVE'))) ||
      (user.role === 'FREELANCER' && (m.status === 'FUNDED' || c.status === 'DRAFT')) ||
      (user.role === 'ARBITRATOR' && m.status === 'DISPUTED'),
  )
  const other = user.role === 'CLIENT' ? c.freelancerName : user.role === 'FREELANCER' ? c.clientName : `${c.clientName} → ${c.freelancerName}`
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active || undefined}
      className={cn(
        'relative w-full rounded-xl border p-3.5 text-left transition-[color,background-color,border-color,box-shadow,opacity] outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        active ? 'border-primary/50 bg-card shadow-sm ring-1 ring-primary/30' : 'border-transparent bg-card/60 hover:border-border hover:bg-card',
      )}
    >
      {active && <motion.span layoutId="contract-active" transition={GLIDE} className="absolute inset-y-3 left-0 w-1 rounded-r-full bg-primary" />}
      <div className="flex items-start gap-2">
        <p className="line-clamp-2 min-w-0 flex-1 text-sm font-semibold">{c.title}</p>
        {attention && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" title="Needs your attention" />}
      </div>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{other}</p>
      <div className="mt-2 flex items-center justify-between gap-2">
        <StatusPill status={c.status} className="h-5" />
        <span className="text-sm font-semibold tabular">{formatInrShort(total)}</span>
      </div>
    </button>
  )
}

export function ContractsWorkspace({
  contracts,
  user,
  selectedId,
  onSelect,
  highlightMilestone,
  showList,
  emptyAction,
}: {
  contracts: ContractDetail[]
  user: SessionUser
  selectedId: number | null
  onSelect: (id: number) => void
  highlightMilestone: number | null
  /** With a single contract the list would only repeat the panel beside it. */
  showList: boolean
  emptyAction?: ReactNode
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return contracts
    return contracts.filter((c) => [c.title, c.clientName, c.freelancerName, ...c.milestones.map((m) => m.title)].some((s) => s.toLowerCase().includes(q)))
  }, [contracts, query])
  const selected = contracts.find((c) => c.id === selectedId) ?? contracts[0] ?? null

  if (contracts.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed bg-card p-10 text-center">
        <p className="font-heading text-lg font-medium">No contracts yet</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          {user.role === 'CLIENT'
            ? 'Create a contract with a freelancer’s email, add milestones, then lock the first one.'
            : user.role === 'FREELANCER'
              ? 'When a client invites you by email, the contract appears here for you to accept.'
              : 'Contracts appear here as clients create them.'}
        </p>
        {emptyAction && <div className="mt-5 flex justify-center">{emptyAction}</div>}
      </div>
    )
  }

  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-5', showList && 'lg:grid-cols-[300px_minmax(0,1fr)]')}>
      {showList && (
      <div className="min-w-0 lg:sticky lg:top-20 lg:self-start">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter contracts" aria-label="Filter contracts" className="h-9 rounded-xl bg-card pl-9" />
        </div>
        <div className="mt-3 flex max-h-[70vh] flex-col gap-1.5 overflow-y-auto pr-1 max-lg:flex-row max-lg:overflow-x-auto max-lg:[&>*]:min-w-64">
          {filtered.map((c) => (
            <ContractListItem key={c.id} c={c} user={user} active={selected?.id === c.id} onSelect={() => onSelect(c.id)} />
          ))}
          {filtered.length === 0 && <p className="p-3 text-sm text-muted-foreground">No contract matches “{query}”.</p>}
        </div>
      </div>
      )}
      <AnimatePresence mode="wait">
        {selected && (
          <motion.div key={selected.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18 }}>
            <ContractDetailPanel contract={selected} user={user} highlightMilestone={highlightMilestone} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
