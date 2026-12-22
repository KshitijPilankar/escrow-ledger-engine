/*
 * ActiveContractsCard: up to four live contracts, disputes and contracts waiting on you first (after the
 * Hectra "Gross Volume" card). Each row is one button that opens the contract:
 *   title + other party          ·  Newsreader total + milestones released
 *   a calibrated meter: released value over contract value, with an end cap and ruler ticks beneath
 *   what happens next            ·  money held
 *
 * The meter is one colour: indigo, or amber while a milestone is in arbitration. Titles wrap, never truncate.
 * The search field appears only when there are more than three live contracts.
 */
import { useState } from 'react'
import { Search } from 'lucide-react'
import { cn } from 'cn'
import { formatInrShort, type ContractDetail, type SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import type { AttentionItem } from '../attention'
import { contractLine, counterparty, useActiveContracts, useOpenContract } from './model'
import { DIVIDE, QuietLink, ROW, RULE, Rupees, SectionTitle, STROKE, SURFACE } from './parts'

const SHOWN = 4
const SEARCH_FROM = 4

/** Evenly spaced 1 px hairlines in the current text colour. */
const RULER = 'absolute inset-y-0 left-0 bg-[repeating-linear-gradient(to_right,currentColor_0_1px,transparent_1px_6px)]'

function Meter({ value, disputed }: { value: number; disputed: boolean }) {
  const width = `${value * 100}%`
  const fill = disputed ? 'bg-amber-500' : 'bg-indigo-500'
  return (
    <span className="mt-3 block" aria-hidden>
      <span className="relative block h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.06]">
        <span className={cn('absolute inset-y-0 left-0 rounded-full', fill)} style={{ width }} />
        {/* End cap: a crisp tick where the fill stops, kept inside the track at 100 %. */}
        <span className={cn('absolute -inset-y-[3px] w-0.5 rounded-full', fill)} style={{ left: `min(calc(${width} + 2px), calc(100% - 2px))` }} />
      </span>
      <span className="relative mt-[7px] block h-0.5">
        <span className={cn(RULER, 'w-full text-slate-300 dark:text-white/[0.16]')} />
        <span className={cn(RULER, disputed ? 'text-amber-500' : 'text-indigo-500')} style={{ width }} />
      </span>
    </span>
  )
}

function ContractRow({ c, user }: { c: ContractDetail; user: SessionUser }) {
  const open = useOpenContract()
  const line = contractLine(c, user.role)

  return (
    <li>
      <button type="button" onClick={() => open(c.id)} className={cn(ROW, 'block w-full px-5 py-4 text-left')}>
        <span className="flex items-start justify-between gap-x-5">
          <span className="min-w-0">
            <span className="block text-sm font-medium text-pretty">{c.title}</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">{line.who}</span>
          </span>
          <span className="shrink-0 text-right">
            <Rupees text={formatInrShort(line.total)} className="block text-[18px] leading-5 font-medium" />
            <span className="mt-0.5 block text-xs text-muted-foreground tabular" title={line.released === null ? undefined : 'Share of the contract value released'}>
              {line.progress}
            </span>
          </span>
        </span>

        {line.released !== null && <Meter value={line.released} disputed={line.disputed} />}

        <span className="mt-2.5 flex items-baseline justify-between gap-x-5 text-xs text-muted-foreground">
          <span className="min-w-0 text-pretty">
            {line.focus.milestone && <>{line.focus.milestone}{'\u00a0'}· </>}
            <span className={cn(line.disputed && 'text-amber-700 dark:text-amber-400')}>{line.focus.status}</span>
          </span>
          {line.held && <span className="shrink-0 tabular">{line.held}</span>}
        </span>
      </button>
    </li>
  )
}

export function ActiveContractsCard({ user, data, items, className }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[]; className?: string }) {
  const live = useActiveContracts(data, items)
  const [query, setQuery] = useState('')
  const searchable = live.length >= SEARCH_FROM
  const q = searchable ? query.trim().toLowerCase() : ''
  const shown = live.filter((c) => !q || `${c.title} ${counterparty(c, user.role)}`.toLowerCase().includes(q)).slice(0, SHOWN)

  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden', className)} aria-labelledby="overview-contracts">
      <SectionTitle id="overview-contracts" title="Active contracts" className="px-5 pt-5 pb-3">
        {data.contracts.length > 0 && (
          <QuietLink to="/contracts" className="text-xs">
            All contracts
          </QuietLink>
        )}
      </SectionTitle>

      {searchable && (
        <label className="relative mx-5 mb-4 block">
          <span className="sr-only">Search active contracts</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by contract or person"
            className="h-9 w-full rounded-lg border border-slate-900/[0.1] bg-transparent pr-3 pl-8 text-base outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/50 sm:text-[13px] dark:border-white/[0.1]"
          />
        </label>
      )}

      {shown.length === 0 ? (
        <p className={cn('border-t px-5 py-5 text-sm text-muted-foreground', RULE)}>{q ? `No active contract matches “${query.trim()}”.` : 'No active contracts. Finished work stays in Contracts.'}</p>
      ) : (
        <ul className={cn('divide-y border-t', RULE, DIVIDE)}>
          {shown.map((c) => (
            <ContractRow key={c.id} c={c} user={user} />
          ))}
        </ul>
      )}
    </section>
  )
}
