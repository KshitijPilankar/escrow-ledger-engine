/*
 * ActiveContractsCard: up to four live contracts as mini-cards, disputes and contracts waiting on you first.
 * Each card: title + other party and a segmented arc of where the contract's money is. Milestone-level status
 * notes stay on the contract itself: a fixed line here contradicts whichever arc segment is hovered.
 *
 * Cards sit two across from md up; an odd last card (or a lone contract) spans the row with arc and
 * breakdown side by side. Header and arc share subgrid rows, so neighbours line up even when one title
 * wraps or one breakdown is longer. The title button stretches over the card; only the arc, the breakdown
 * rows and the ↗ button sit above it. The search field appears only when there are more than four live contracts.
 */
import { useState } from 'react'
import { ArrowUpRight, Search } from 'lucide-react'
import { cn } from 'cn'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ContractDetail, SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import type { AttentionItem } from '../attention'
import { ContractArcGauge } from './ContractArcGauge'
import { contractLine, counterparty, useActiveContracts, useOpenContract } from './model'
import { QuietLink, SectionTitle, STROKE, SURFACE } from './parts'

const SHOWN = 4

function ContractCard({ c, user, wide }: { c: ContractDetail; user: SessionUser; wide: boolean }) {
  const open = useOpenContract()
  const line = contractLine(c, user.role)

  return (
    <li
      className={cn(
        SURFACE,
        'group relative flex min-w-0 flex-col p-5 pb-6 transition-colors duration-150 ease-out hover:border-slate-900/[0.16] dark:hover:border-white/[0.16]',
        wide ? 'md:col-span-2' : 'md:row-span-2 md:grid md:grid-rows-subgrid md:gap-y-0',
      )}
    >
      <div className="flex items-start justify-between gap-x-4">
        <div className="min-w-0">
          <h3 className="text-[14.5px] leading-snug font-medium text-pretty">
            <button
              type="button"
              onClick={() => open(c.id)}
              className="text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring/60"
            >
              {c.title}
            </button>
          </h3>
          <p className="mt-0.5 text-[13px] text-muted-foreground">{line.who}</p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => open(c.id)}
              aria-label={`Open contract details: ${c.title}`}
              className="relative z-10 -mt-1.5 -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors duration-150 ease-out outline-none group-hover:text-foreground hover:bg-slate-900/[0.06] focus-visible:ring-2 focus-visible:ring-ring/60 dark:hover:bg-white/[0.08]"
            >
              <ArrowUpRight className="size-4" strokeWidth={STROKE} aria-hidden />
            </button>
          </TooltipTrigger>
          <TooltipContent>Open contract details</TooltipContent>
        </Tooltip>
      </div>

      {/* Above the stretched title button, but only its interactive parts take the pointer. */}
      <ContractArcGauge slices={line.slices} caption={line.progress} onSelect={() => open(c.id)} split={wide} className="pointer-events-none relative z-10 mt-5" />
    </li>
  )
}

export function ActiveContractsCard({ user, data, items, className }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[]; className?: string }) {
  const live = useActiveContracts(data, items)
  const [query, setQuery] = useState('')
  const searchable = live.length > SHOWN
  const q = searchable ? query.trim().toLowerCase() : ''
  const shown = live.filter((c) => !q || `${c.title} ${counterparty(c, user.role)}`.toLowerCase().includes(q)).slice(0, SHOWN)

  return (
    <section className={cn('min-w-0', className)} aria-labelledby="overview-contracts">
      <SectionTitle id="overview-contracts" title="Active contracts" className="mb-3">
        {data.contracts.length > 0 && (
          <QuietLink to="/contracts" className="text-xs">
            All contracts
          </QuietLink>
        )}
      </SectionTitle>

      {searchable && (
        <label className="relative mb-4 block">
          <span className="sr-only">Search active contracts</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by contract or person"
            className="h-9 w-full rounded-lg border border-slate-900/[0.1] bg-white pr-3 pl-8 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-[13px] dark:border-white/[0.1] dark:bg-[#101015]"
          />
        </label>
      )}

      {shown.length === 0 ? (
        <p className={cn(SURFACE, 'p-5 text-sm text-muted-foreground')}>{q ? `No active contract matches “${query.trim()}”.` : 'No active contracts. Finished work stays in Contracts.'}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {shown.map((c, i) => (
            <ContractCard key={c.id} c={c} user={user} wide={shown.length % 2 === 1 && i === shown.length - 1} />
          ))}
        </ul>
      )}
    </section>
  )
}
