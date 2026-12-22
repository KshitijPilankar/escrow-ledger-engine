import { Link } from 'react-router-dom'
import { Check, Plus } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import type { ContractDetail, SessionUser } from '@/lib/api'
import { CTA } from './shell-kit'
import { useActions } from './workspace/actions'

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
