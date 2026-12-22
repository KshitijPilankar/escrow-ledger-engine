/*
 * V2 — the "minimal" Overview from the 2026-12-21 redesign (balance strip, full-width action list,
 * contracts + ledger split), copied as-is from the working tree for side-by-side comparison.
 * Dashboard.tsx + Insights.tsx merged into one self-contained file; do not polish.
 */
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Check, Plus } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInrShort, formatRelative, type ContractDetail, type LedgerTxType, type SessionUser, type UserRole } from '@/lib/api'
import { greeting, greetingName } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { attentionItems, type AttentionItem } from '../attention'
import { useCases, type Case } from '../cases'
import { CTA, STROKE, SURFACE } from '../shell-kit'
import { useActions } from '../workspace/actions'

/* ================================================================ balance strip */

interface Figure {
  label: string
  paise: number
  sub: string
}


/** Three figures per role, the first being the one the page is about. */
function figuresFor(user: SessionUser, data: WorkspaceData): Figure[] {
  const t = escrowTotals(data.contracts)
  const locked = t.locked + t.disputed
  const ms = data.contracts.flatMap((c) => c.milestones)
  const held = ms.filter((m) => m.status === 'FUNDED' || m.status === 'SUBMITTED' || m.status === 'DISPUTED').length
  const settledCount = ms.filter((m) => m.status === 'RELEASED').length
  const refunded = t.refunded ? ` · ${formatInrShort(t.refunded)} refunded` : ''
  const settled = settledCount ? `${plural(settledCount, 'milestone')} settled${refunded}` : `Nothing released yet${refunded}`
  const lockedSub = (tail: string) => (held ? `${plural(held, 'milestone')} ${tail}` : 'Nothing locked yet')
  const wallet = data.wallet?.balancePaise ?? 0

  switch (user.role) {
    case 'CLIENT':
      return [
        { label: 'Locked in escrow', paise: locked, sub: lockedSub('protected') },
        { label: 'Released to freelancers', paise: t.released, sub: settled },
        { label: 'Available wallet', paise: wallet, sub: wallet > 0 ? 'Ready to fund' : 'Refunds land here' },
      ]
    case 'FREELANCER':
      return [
        { label: 'Locked for you', paise: locked, sub: lockedSub('safe in escrow') },
        { label: 'Released to you', paise: t.released, sub: settled },
        { label: 'Available wallet', paise: wallet, sub: 'Your earnings so far' },
      ]
    case 'ARBITRATOR': {
      const queue = data.disputes ?? []
      return [
        { label: 'Under dispute', paise: queue.reduce((s, d) => s + d.amountPaise, 0), sub: `${plural(queue.length, 'open case')} in your queue` },
        { label: 'Locked in escrow', paise: locked, sub: lockedSub('held platform-wide') },
        { label: 'Released', paise: t.released, sub: settled },
      ]
    }
    case 'ADMIN': {
      const accounts = data.accounts ?? []
      const wallets = accounts.filter((a) => a.type === 'WALLET')
      const escrow = accounts.filter((a) => a.type === 'ESCROW').reduce((s, a) => s + a.balancePaise, 0)
      return [
        { label: 'Locked in escrow', paise: accounts.length ? escrow : locked, sub: lockedSub('held') },
        { label: 'Released', paise: t.released, sub: settled },
        { label: 'All wallets', paise: wallets.reduce((s, a) => s + a.balancePaise, 0), sub: plural(wallets.length, 'member wallet') },
      ]
    }
  }
}

function share(part: number, total: number): string {
  if (!part || !total) return '0%'
  const pct = (part / total) * 100
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`
}

/** Where milestone value stands: locked, released, still to fund. Two data colours and neutral zinc, nothing else. */
function Allocation({ data }: { data: WorkspaceData }) {
  const t = escrowTotals(data.contracts)
  const parts = [
    { key: 'locked', label: 'Locked', value: t.locked + t.disputed, bar: 'bg-indigo-500' },
    { key: 'released', label: 'Released', value: t.released, bar: 'bg-emerald-500' },
    { key: 'pending', label: 'Awaiting funds', value: t.pending, bar: 'bg-zinc-300 dark:bg-zinc-700' },
  ]
  const total = parts.reduce((s, p) => s + p.value, 0)
  if (!total) return null

  return (
    <div className="flex flex-col gap-2.5 border-t px-5 py-3.5 sm:flex-row sm:items-center sm:gap-6 dark:border-white/[0.07]">
      <div className="flex h-1 w-full min-w-0 shrink-0 gap-px sm:w-auto sm:flex-1 overflow-hidden rounded-full bg-muted dark:bg-white/[0.04]" role="img" aria-label={parts.map((p) => `${p.label} ${share(p.value, total)}`).join(', ')}>
        {parts.map((p) => (p.value ? <span key={p.key} className={cn('h-full', p.bar)} style={{ width: `${(p.value / total) * 100}%` }} /> : null))}
      </div>
      <ul className="flex shrink-0 flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden>
        {parts.map((p) => (
          <li key={p.key} className="flex items-center gap-1.5" title={formatInrShort(p.value)}>
            <span className={cn('h-1 w-2.5 rounded-full', p.bar)} />
            {p.label}
            <span className="font-medium text-foreground tabular">{share(p.value, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** One hairline panel, three figures divided by rules, the allocation line along its foot. */
export function BalanceStrip({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const figures = figuresFor(user, data)
  return (
    <section className={cn(SURFACE, 'min-w-0')} aria-label="Balances">
      {/* Phone: the main figure on its own row, the other two side by side. */}
      <dl className="grid grid-cols-2 sm:grid-cols-3">
        {figures.map((f, i) => (
          <div
            key={f.label}
            className={cn(
              'min-w-0 px-5 py-4 sm:py-5 dark:border-white/[0.07]',
              i === 0 ? 'col-span-2 border-b sm:col-span-1 sm:border-b-0' : 'border-l',
              i === 1 && 'border-l-0 sm:border-l',
            )}
          >
            <dt className="text-sm text-muted-foreground sm:truncate">{f.label}</dt>
            <dd className={cn('mt-1.5 truncate font-semibold tracking-tight tabular', i === 0 ? 'text-3xl' : 'text-2xl leading-9')}>{formatInrShort(f.paise)}</dd>
            <dd className="mt-1 truncate text-xs text-muted-foreground">{f.sub}</dd>
          </div>
        ))}
      </dl>
      <Allocation data={data} />
    </section>
  )
}

/* ================================================================ quickstart (no contracts yet) */

interface Step {
  title: string
  body: string
  done: boolean
}

function clientSteps(contracts: ContractDetail[]): Step[] {
  const ms = contracts.flatMap((c) => c.milestones)
  return [
    { title: 'Create a contract', body: 'Invite a freelancer by email and set your review window', done: contracts.length > 0 },
    { title: 'Lock Milestone #1', body: 'Fund only the first stage before work begins', done: ms.some((m) => m.status !== 'PENDING_FUNDING') },
    { title: 'Review & release', body: 'Approve deliverables or let the review window auto-release', done: ms.some((m) => m.status === 'RELEASED') },
  ]
}

function freelancerSteps(contracts: ContractDetail[]): Step[] {
  const ms = contracts.flatMap((c) => c.milestones)
  return [
    { title: 'Accept a contract', body: 'A client invites you by email; accepting lets them lock funds', done: contracts.some((c) => c.status !== 'DRAFT') },
    { title: 'Deliver Milestone #1', body: 'Upload your work once the client has locked the first stage', done: ms.some((m) => ['SUBMITTED', 'DISPUTED', 'RELEASED'].includes(m.status)) },
    { title: 'Get paid', body: 'Released when approved, or automatically when the review window ends', done: ms.some((m) => m.status === 'RELEASED') },
  ]
}

export function Quickstart({ user, contracts }: { user: SessionUser; contracts: ContractDetail[] }) {
  const { open } = useActions()
  const isClient = user.role === 'CLIENT'
  const steps = isClient ? clientSteps(contracts) : freelancerSteps(contracts)
  const doneCount = steps.filter((s) => s.done).length
  const current = steps.findIndex((s) => !s.done)
  const draft = contracts.find((c) => c.status === 'DRAFT')
  const active = contracts.find((c) => c.status === 'ACTIVE')

  /** The live step's action, or null when it waits on the other side. */
  function action(i: number): React.ReactNode | null {
    if (isClient && i === 0) {
      return (
        <Button className={cn(CTA, 'active:scale-[0.98] transition-[background-color,scale] duration-150 ease-out')} onClick={() => open({ kind: 'create-contract' })}>
          <Plus aria-hidden /> New contract
        </Button>
      )
    }
    const target = isClient ? (i === 1 ? active : undefined) : i === 0 ? draft : active
    if (!target) return null
    const label = isClient ? 'Add milestone' : i === 0 ? 'Review invite' : 'Open contract'
    return (
      <Button asChild variant="outline" className="h-9 rounded-lg px-3.5 transition-[background-color,scale] duration-150 ease-out active:scale-[0.98] dark:border-white/[0.1] dark:bg-white/[0.03] dark:hover:bg-white/[0.06]">
        <Link to="/contracts" state={{ contractId: target.id, at: Date.now() }}>
          {label}
        </Link>
      </Button>
    )
  }

  function waiting(i: number): string {
    if (i === current) {
      if (isClient) return 'Waiting for acceptance'
      return i === 0 ? 'Waiting for an invite' : 'Waiting for funds'
    }
    return i === steps.length - 1 ? 'Final step' : 'Next step'
  }

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 pt-1 pb-3">
        <p className="text-sm text-muted-foreground">{isClient ? 'Three steps to your first protected payment.' : 'Three steps to your first escrow payout.'}</p>
        <span className="text-xs text-muted-foreground tabular">
          {doneCount} of {steps.length} done
        </span>
      </div>

      <ol className="divide-y border-t dark:divide-white/[0.07] dark:border-white/[0.07]">
        {steps.map((s, i) => {
          const live = i === current
          const act = live ? action(i) : null
          return (
            <li key={s.title} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-4" aria-current={live ? 'step' : undefined}>
              <div className="flex min-w-0 flex-1 items-start gap-4">
                <span className={cn('w-6 shrink-0 pt-px text-xs font-medium tabular', s.done ? 'text-emerald-700 dark:text-emerald-400' : live ? 'text-foreground' : 'text-muted-foreground')}>
                  {s.done ? <Check className="size-4" strokeWidth={2} aria-label="Done" /> : String(i + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0">
                  <p className={cn('text-sm font-medium', !live && 'text-muted-foreground')}>{s.title}</p>
                  <p className="mt-0.5 text-sm text-muted-foreground">{s.body}</p>
                </div>
              </div>
              <div className="shrink-0 pl-10 sm:pl-0">
                {s.done ? <span className="text-xs text-muted-foreground">Done</span> : act ?? <span className="text-xs text-muted-foreground">{waiting(i)}</span>}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/* ================================================================ dashboard (working-tree Dashboard.tsx) */

/* ================================================================ shared bits */

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

/** Hover is a colour change only: 150 ms, ease-out, no transition-all. */
const ROW = 'transition-colors duration-150 ease-out outline-none hover:bg-muted/50 focus-visible:bg-muted/60 dark:hover:bg-white/[0.025] dark:focus-visible:bg-white/[0.04]'

const LINE = 'divide-y dark:divide-white/[0.07]'

function QuietLink({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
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

function SectionHead({ id, title, count, link }: { id: string; title: string; count?: number; link?: { to: string; label: string } }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
      <h2 id={id} className="flex items-baseline gap-2 text-sm font-medium">
        {title}
        {count !== undefined && <span className="font-normal text-muted-foreground tabular">{count}</span>}
      </h2>
      {link && (
        <QuietLink to={link.to} className="text-xs">
          {link.label}
        </QuietLink>
      )}
    </div>
  )
}

/** Not waiting on you: a dispute someone else is deciding. */
const isWaitingOnYou = (it: AttentionItem) => !it.key.startsWith('wait-')

/* ================================================================ header */

function statusLine(user: SessionUser, data: WorkspaceData, waiting: number): string {
  const active = data.contracts.filter((c) => c.status === 'ACTIVE').length
  const onYou = waiting ? `${plural(waiting, 'item')} waiting on you` : 'nothing waiting on you'
  switch (user.role) {
    case 'ARBITRATOR':
      return `${plural(data.disputes?.length ?? 0, 'open dispute')} in your queue`
    case 'ADMIN':
      return `${plural(active, 'active contract')} on the platform · ${waiting ? plural(waiting, 'item') + ' to watch' : 'nothing to watch'}`
    default:
      return data.contracts.length ? `${plural(active, 'active contract')} · ${onYou}` : 'No contracts yet'
  }
}

function OverviewHeader({ user, data, waiting }: { user: SessionUser; data: WorkspaceData | null; waiting: number }) {
  const link = user.role === 'ARBITRATOR' ? { to: '/disputes', label: 'Disputes' } : { to: '/inspector', label: 'Ledger inspector' }
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">
          {greeting()}, {greetingName(user.fullName, user.role)}
        </h1>
        {data && <p className="mt-1 text-sm text-muted-foreground">{statusLine(user, data, waiting)}</p>}
      </div>
      <QuietLink to={link.to}>{link.label}</QuietLink>
    </div>
  )
}

/* ================================================================ needs your action */

/** Indigo for money to move, amber only for disputes and problems. */
function dotFor(it: AttentionItem): string {
  if (it.tone === 'warning') return 'bg-amber-500'
  if (it.tone === 'neutral') return 'bg-zinc-400 dark:bg-zinc-500'
  return 'bg-indigo-500'
}

function actionLabel(it: AttentionItem, role: UserRole): string {
  const amount = it.milestone ? formatInrShort(it.milestone.amountPaise) : ''
  const kind = it.key.slice(0, it.key.indexOf('-'))
  switch (kind) {
    case 'review':
      return 'Review'
    case 'fund':
      return `Fund ${amount}`
    case 'reclaim':
      return 'Reclaim'
    case 'deliver':
      return 'Upload'
    case 'accept':
      return 'Review invite'
    case 'dispute':
      return role === 'ARBITRATOR' ? 'Decide' : 'Open dispute'
    case 'wait':
      return 'Open dispute'
    default:
      return 'Open'
  }
}

/** Urgency in words: "Due in 3 days", "Auto-releases in 2 d 4 h". */
function metaFor(it: AttentionItem): string {
  const kind = it.key.slice(0, it.key.indexOf('-'))
  const m = it.milestone
  if ((kind === 'fund' || kind === 'deliver') && m) {
    const when = formatRelative(m.dueAt)
    return new Date(m.dueAt).getTime() >= Date.now() ? `Due ${when}` : `Was due ${when}`
  }
  if (kind === 'review' || kind === 'auto') return it.detail.endsWith(' left') ? `Auto-releases in ${it.detail.slice(0, -5)}` : it.detail
  return it.detail
}

const VISIBLE_ACTIONS = 4

function NeedsAction({ user, items }: { user: SessionUser; items: AttentionItem[] }) {
  const navigate = useNavigate()

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-2.5 rounded-xl border px-5 py-3 text-sm text-muted-foreground dark:border-white/[0.08]" role="status">
        <Check className="size-4 shrink-0 text-emerald-700 dark:text-emerald-400" strokeWidth={2} aria-hidden />
        <span>
          <span className="font-medium text-foreground">All caught up</span> — no pending approvals or disputes
        </span>
      </div>
    )
  }

  const shown = items.slice(0, VISIBLE_ACTIONS)
  const more = items.length > VISIBLE_ACTIONS ? (user.role === 'ARBITRATOR' ? { to: '/disputes', label: 'View all' } : { to: '/contracts', label: 'View all' }) : undefined

  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="needs-title">
      <SectionHead id="needs-title" title="Needs your action" count={items.length} link={more} />
      <ul className={cn(LINE, 'border-t dark:border-white/[0.07]')}>
        {shown.map((it) => (
          <li key={it.key}>
            <button
              type="button"
              onClick={() => navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })}
              className={cn(ROW, 'group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-5 py-3 text-left')}
            >
              <span className={cn('size-1.5 rounded-full', dotFor(it))} aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-sm">
                  <span className="font-medium tabular">{it.verb}</span>
                  <span className="hidden text-muted-foreground md:inline"> · {it.contract.title}</span>
                </span>
                <span className="block truncate text-xs text-muted-foreground md:hidden">
                  {metaFor(it)} · {it.contract.title}
                </span>
              </span>
              <span className="flex items-center gap-4">
                <span className="hidden text-xs whitespace-nowrap text-muted-foreground tabular md:inline">{metaFor(it)}</span>
                <span className="inline-flex h-8 items-center gap-1 rounded-md border px-3 text-xs font-medium whitespace-nowrap tabular transition-[background-color,border-color,scale] duration-150 ease-out group-hover:border-foreground/20 group-hover:bg-background group-active:scale-[0.98] dark:border-white/[0.1] dark:group-hover:border-white/[0.18] dark:group-hover:bg-white/[0.04]">
                  {actionLabel(it, user.role)}
                  <ArrowRight className="size-3 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/* ================================================================ active contracts */

function counterparty(c: ContractDetail, role: UserRole): string {
  if (c.status === 'DRAFT') return role === 'FREELANCER' ? `Invite from ${c.clientName}` : `Awaiting ${c.freelancerName}`
  if (role === 'CLIENT') return c.freelancerName
  if (role === 'FREELANCER') return c.clientName
  return `${c.clientName} → ${c.freelancerName}`
}

function contractFigures(c: ContractDetail) {
  const live = c.milestones.filter((m) => m.status !== 'CANCELLED')
  const sum = (s: string[]) => live.filter((m) => s.includes(m.status)).reduce((n, m) => n + m.amountPaise, 0)
  const total = live.reduce((n, m) => n + m.amountPaise, 0)
  const payable = total - sum(['REFUNDED'])
  return {
    total,
    payable,
    released: sum(['RELEASED']),
    locked: sum(['FUNDED', 'SUBMITTED']),
    disputed: sum(['DISPUTED']),
    funded: live.filter((m) => m.status !== 'PENDING_FUNDING').length,
    count: live.length,
  }
}

function MiniBar({ f }: { f: ReturnType<typeof contractFigures> }) {
  const pct = (v: number) => (f.payable ? `${(v / f.payable) * 100}%` : '0%')
  return (
    <span className="flex h-1 w-full overflow-hidden rounded-full bg-muted dark:bg-white/[0.06]" aria-hidden>
      <span className="h-full bg-emerald-500" style={{ width: pct(f.released) }} />
      <span className="h-full bg-indigo-500" style={{ width: pct(f.locked) }} />
      <span className="h-full bg-amber-500" style={{ width: pct(f.disputed) }} />
    </span>
  )
}

const VISIBLE_CONTRACTS = 6

function ActiveContracts({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const navigate = useNavigate()
  const { open } = useActions()
  const canStart = user.role === 'CLIENT' || user.role === 'FREELANCER'
  const live = useMemo(
    () =>
      data.contracts
        .filter((c) => c.status === 'ACTIVE' || c.status === 'DRAFT')
        .sort((a, b) => (a.status === b.status ? b.createdAt.localeCompare(a.createdAt) : a.status === 'ACTIVE' ? -1 : 1)),
    [data.contracts],
  )

  if (canStart && data.contracts.length === 0) {
    return (
      <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="contracts-title">
        <SectionHead id="contracts-title" title={user.role === 'CLIENT' ? 'Start your first escrow contract' : 'Get your first escrow payout'} />
        <Quickstart user={user} contracts={data.contracts} />
      </section>
    )
  }

  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="contracts-title">
      <SectionHead id="contracts-title" title="Active contracts" count={live.length} link={data.contracts.length ? { to: '/contracts', label: 'All contracts' } : undefined} />
      {live.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4 dark:border-white/[0.07]">
          <p className="text-sm text-muted-foreground">No active contracts. Finished work stays in Contracts.</p>
          {user.role === 'CLIENT' && (
            <Button className={cn(CTA, 'h-8 transition-[background-color,scale] duration-150 ease-out active:scale-[0.98]')} onClick={() => open({ kind: 'create-contract' })}>
              <Plus aria-hidden /> New contract
            </Button>
          )}
        </div>
      ) : (
        <ul className={cn(LINE, 'border-t dark:border-white/[0.07]')}>
          {live.slice(0, VISIBLE_CONTRACTS).map((c) => {
            const f = contractFigures(c)
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } })}
                  className={cn(ROW, 'grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2.5 px-5 py-3.5 text-left sm:grid-cols-[minmax(0,1fr)_7rem_6rem]')}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{counterparty(c, user.role)}</span>
                  </span>
                  <span className="order-last col-span-2 flex items-center gap-3 sm:order-none sm:col-span-1 sm:block">
                    <MiniBar f={f} />
                    <span className="block shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular sm:mt-1.5">
                      {f.count ? `${f.funded} of ${f.count} funded` : 'No milestones yet'}
                    </span>
                  </span>
                  <span className="text-right text-sm font-medium tabular">{formatInrShort(f.total)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ recent ledger movements */

interface MovementRow {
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

const VISIBLE_MOVES = 5

function ledgerMoves(data: WorkspaceData): MovementRow[] {
  if (!data.ledger) return []
  return [...data.ledger]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
    .slice(0, VISIBLE_MOVES)
    .map((r) => ({ key: `tx-${r.transactionId}`, ...MOVE[r.type], title: r.milestoneTitle, when: formatRelative(r.createdAt), amount: formatInrShort(r.amountPaise) }))
}

/** The arbitrator's feed: disputes opened and decided, so a quiet queue never reads as "none ever". */
function disputeMoves(cases: Case[]): MovementRow[] {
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
    .slice(0, VISIBLE_MOVES)
    .map((e) => e.row)
}

function RecentMovements({ data, version }: { data: WorkspaceData; version: Date | null }) {
  const viaLedger = !!data.ledger
  const { cases, error } = useCases(viaLedger ? undefined : data.contracts, version)
  const loading = !viaLedger && !cases && !error
  const rows = viaLedger ? ledgerMoves(data) : disputeMoves(cases ?? [])

  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="moves-title">
      <SectionHead
        id="moves-title"
        title={viaLedger ? 'Recent ledger movements' : 'Recent disputes'}
        link={rows.length ? (viaLedger ? { to: '/payments', label: 'All transactions' } : { to: '/disputes', label: 'Disputes centre' }) : undefined}
      />
      {loading ? (
        <div className="space-y-3 border-t px-5 py-4 dark:border-white/[0.07]" aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="border-t px-5 py-4 text-sm text-muted-foreground dark:border-white/[0.07]">
          {viaLedger ? 'No money has moved yet. Locked milestones show up here.' : error ? 'We could not load past disputes. Open the Disputes centre to try again.' : 'No disputes have been opened.'}
        </p>
      ) : (
        <ul className={cn(LINE, 'border-t dark:border-white/[0.07]')}>
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[4.75rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-5 py-3">
              <span className={cn('text-xs font-medium', r.tone)}>{r.label}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm">{r.title}</span>
                <span className="block text-xs text-muted-foreground">{r.when}</span>
              </span>
              <span className="text-right text-sm font-medium tabular">{r.amount}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ page */

function OverviewSkeleton() {
  return (
    <div aria-busy>
      <div className="mb-6 space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-[148px] rounded-xl" />
        <Skeleton className="h-40 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-12">
          <Skeleton className="h-72 rounded-xl lg:col-span-7" />
          <Skeleton className="h-72 rounded-xl lg:col-span-5" />
        </div>
      </div>
    </div>
  )
}

export default function OverviewV2() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, error, lastUpdated, refresh } = useWorkspace()
  const items = useMemo(() => (data ? attentionItems(user, data.contracts) : []), [user, data])
  const waiting = items.filter(isWaitingOnYou).length

  if (loading && !data) return <OverviewSkeleton />

  return (
    <div>
      <OverviewHeader user={user} data={data} waiting={waiting} />

      {error && (
        <div role="alert" className="mb-4 flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="size-4 shrink-0" strokeWidth={STROKE} aria-hidden /> {error}
          <Button size="sm" variant="outline" className="ml-auto h-7 rounded-md" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      )}

      {data && (
        <div className="space-y-4">
          <BalanceStrip user={user} data={data} />
          <NeedsAction user={user} items={items} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-12 lg:items-start">
            <div className="min-w-0 lg:col-span-7">
              <ActiveContracts user={user} data={data} />
            </div>
            <div className="min-w-0 lg:col-span-5">
              <RecentMovements data={data} version={lastUpdated} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
