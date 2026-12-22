import { Link } from 'react-router-dom'
import { Check, Plus } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { formatInrShort, type ContractDetail, type SessionUser } from '@/lib/api'
import { escrowTotals, type WorkspaceData } from '@/lib/workspace'
import { CTA, SURFACE } from './shell-kit'
import { useActions } from './workspace/actions'

/* ================================================================ balance strip */

interface Figure {
  label: string
  paise: number
  sub: string
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`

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
