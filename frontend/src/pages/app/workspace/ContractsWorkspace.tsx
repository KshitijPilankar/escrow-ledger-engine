/*
 * Contracts: a calm list rail beside the selected contract (header, money card, milestone timeline).
 * Hairlines and type carry the hierarchy: no status pills, no progress bars, no tutorial boxes.
 */
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ListChecks, Plus, Search } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/motion/CopyButton'
import { EmptyState } from '@/components/empty-state'
import { api, firstName, formatInrShort, formatRelative, type ContractDetail, type SessionUser } from '@/lib/api'
import { contractLine, counterparty, liveMilestones } from '../overview/model'
import { DIVIDE, ROW, Rupees, STROKE, SURFACE } from '../overview/parts'
import { CTA, PRESS } from './press'
import { useActions } from './actions'
import { ContractSummary } from './ContractSummary'
import { contractCue, shortDate } from './milestone-view'
import { MilestoneTimeline } from './MilestoneTimeline'

export const contractTotal = (c: ContractDetail) => liveMilestones(c).reduce((s, m) => s + m.amountPaise, 0)

/* ================================================================ list rail */

function ContractRow({ c, active, onSelect, user }: { c: ContractDetail; active: boolean; onSelect: () => void; user: SessionUser }) {
  const cue = contractCue(c, user)
  const closed = c.status === 'COMPLETED' ? 'Completed' : c.status === 'CANCELLED' ? 'Cancelled' : null
  return (
    <motion.li layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.14 } }} transition={{ duration: 0.18, ease: 'easeOut' }}>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active || undefined}
        className={cn(ROW, 'relative block w-full cursor-pointer px-4 py-3.5 text-left focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset', active && 'bg-indigo-500/[0.05] hover:bg-indigo-500/[0.05] dark:bg-white/[0.05] dark:hover:bg-white/[0.05]')}
      >
        {active && <span className="absolute inset-y-0 left-0 w-0.5 bg-indigo-500" aria-hidden />}
        <span className="block text-[14px] leading-snug font-medium text-pretty">{c.title}</span>
        <span className="mt-1 flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-[13px] text-muted-foreground">{counterparty(c, user.role)}</span>
          <Rupees text={formatInrShort(contractTotal(c))} className="shrink-0 text-[16px] leading-none font-medium" />
        </span>
        <span className="mt-1.5 block text-xs text-muted-foreground tabular">
          {closed ?? contractLine(c, user.role).progress}
          {!closed && cue && (
            <>
              {' · '}
              <span className={cn(cue.alert && 'text-amber-700 dark:text-amber-400')}>{cue.text}</span>
            </>
          )}
        </span>
      </button>
    </motion.li>
  )
}

function ContractList({ contracts, user, selectedId, onSelect }: { contracts: ContractDetail[]; user: SessionUser; selectedId: number | null; onSelect: (id: number) => void }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return contracts
    return contracts.filter((c) => [c.title, c.clientName, c.freelancerName, ...c.milestones.map((m) => m.title)].some((s) => s.toLowerCase().includes(q)))
  }, [contracts, query])

  return (
    <nav aria-label="Contracts" className="min-w-0 lg:sticky lg:top-20 lg:col-span-4 lg:self-start">
      <label className="relative block">
        <span className="sr-only">Filter contracts</span>
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter contracts"
          className="h-9 w-full rounded-lg border border-slate-900/[0.1] bg-white pr-3 pl-8.5 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-[13px] dark:border-white/[0.1] dark:bg-[#101015]"
        />
      </label>
      {shown.length > 0 ? (
        <ul className={cn(SURFACE, 'mt-3 max-h-[20rem] divide-y overflow-y-auto lg:max-h-[calc(100svh-10rem)]', DIVIDE)}>
          <AnimatePresence initial={false} mode="popLayout">
            {shown.map((c) => (
              <ContractRow key={c.id} c={c} user={user} active={selectedId === c.id} onSelect={() => onSelect(c.id)} />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className="px-1 py-4 text-sm text-muted-foreground">No contract matches “{query.trim()}”.</p>
      )}
    </nav>
  )
}

/* ================================================================ selected contract */

function startedText(c: ContractDetail): string {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(c.createdAt).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days < 1) return 'Started today'
  return days < 7 ? `Started ${days === 1 ? 'yesterday' : formatRelative(c.createdAt)}` : `Started ${shortDate(c.createdAt)}`
}

const HAIRLINE = 'h-9 rounded-lg border-slate-900/[0.12] bg-white px-3 hover:bg-slate-50 dark:border-white/[0.12] dark:bg-[#101015] dark:hover:bg-[#15151C]'
const SECONDARY = cn(HAIRLINE, PRESS)

function ContractDetailPanel({ contract, user, linked, pulse }: { contract: ContractDetail; user: SessionUser; linked: number | null; pulse: boolean }) {
  const { open } = useActions()
  const isClient = user.role === 'CLIENT' && contract.clientId === user.id
  const isFreelancer = user.role === 'FREELANCER' && contract.freelancerId === user.id
  const canAdd = isClient && (contract.status === 'DRAFT' || contract.status === 'ACTIVE')
  // An active contract needs no label; the other states are said in words.
  const state = { ACTIVE: null, DRAFT: 'Not accepted yet', COMPLETED: 'Completed', CANCELLED: 'Cancelled' }[contract.status]
  const meta = [counterparty(contract, user.role), state, `${contract.reviewWindowHours}h review window`, startedText(contract)].filter(Boolean).join(' · ')
  const add = () => open({ kind: 'add-milestone', contract })

  return (
    <div className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className="text-xl leading-snug font-semibold tracking-tight text-pretty">{contract.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground tabular">{meta}</p>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground tabular">
            Contract ID #{contract.id}
            <CopyButton value={String(contract.id)} label="Copy contract ID" side="right" />
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(isClient || isFreelancer) && (
            <Button variant="outline" className={SECONDARY} onClick={() => open({ kind: 'share', contract })}>
              Share invite
            </Button>
          )}
          {canAdd && (
            <Button variant="outline" className={SECONDARY} onClick={add}>
              <Plus strokeWidth={1.75} aria-hidden /> Add milestone
            </Button>
          )}
          {isFreelancer && contract.status === 'DRAFT' && (
            <Button
              className={cn(CTA, PRESS)}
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
              Accept contract
            </Button>
          )}
        </div>
      </header>

      {contract.milestones.length === 0 ? (
        <EmptyState
          className={cn(SURFACE, 'py-10')}
          icon={ListChecks}
          title="No milestones yet"
          line={isClient ? 'Split the project into deliverables, each with its own amount and due date.' : `${firstName(contract.clientName)} hasn’t added milestones yet.`}
          action={
            canAdd ? (
              <Button className={cn(CTA, PRESS)} onClick={add}>
                <Plus aria-hidden /> Add milestone
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {liveMilestones(contract).length > 0 && <ContractSummary contract={contract} user={user} />}
          <MilestoneTimeline contract={contract} user={user} linked={linked} pulse={pulse} />
        </>
      )}
    </div>
  )
}

/* ================================================================ list + detail */

export function ContractsWorkspace({
  contracts,
  user,
  selected,
  onSelect,
  linked,
  pulse,
  showList,
}: {
  contracts: ContractDetail[]
  user: SessionUser
  selected: ContractDetail
  onSelect: (id: number) => void
  /** Milestone the visitor came for (from search, the Overview or Disputes); it starts open. */
  linked: number | null
  /** Briefly tint and scroll to the linked milestone. */
  pulse: boolean
  /** With a single contract the list would only repeat the panel beside it. */
  showList: boolean
}) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-6', showList && 'lg:grid-cols-12')}>
      {showList && <ContractList contracts={contracts} user={user} selectedId={selected.id} onSelect={onSelect} />}
      <motion.div key={selected.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15, ease: 'easeOut' }} className={cn('min-w-0', showList && 'lg:col-span-8')}>
        <ContractDetailPanel contract={selected} user={user} linked={linked} pulse={pulse} />
      </motion.div>
    </div>
  )
}
