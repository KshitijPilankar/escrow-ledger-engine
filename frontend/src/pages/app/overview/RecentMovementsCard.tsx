/*
 * RecentMovementsCard → "Transaction log": the last six ledger movements as a full-width table (after the
 * Hectra transaction log). Date · Milestone · Contract · Amount · Status, with an All / Locked / Released
 * filter. A row opens its contract. On a narrow card each row stacks: milestone and amount, then the
 * contract, then date and status. Arbitrators cannot read the ledger, so they see disputes opened and
 * decided in the same table, without the filter.
 */
import { useState } from 'react'
import { AlertCircle, ArrowDownLeft, ArrowUpRight, RotateCcw, type LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import type { SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import { useMovements, useOpenContract, type MoveFilter, type MoveKind, type Movement } from './model'
import { QuietLink, RULE, Segmented, SURFACE } from './parts'

const SHOWN = 6

/** Flat pastel in light, a 12 % tint in dark; the icon circle and the status tag share it. */
const KIND: Record<MoveKind, { icon: LucideIcon; word: string; tone: string }> = {
  locked: { icon: ArrowDownLeft, word: 'Locked', tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-400/12 dark:text-indigo-300' },
  released: { icon: ArrowUpRight, word: 'Released', tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/12 dark:text-emerald-300' },
  refunded: { icon: RotateCcw, word: 'Refunded', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-400/12 dark:text-rose-300' },
  disputed: { icon: AlertCircle, word: 'Disputed', tone: 'bg-amber-50 text-amber-800 dark:bg-amber-400/12 dark:text-amber-300' },
}

const FILTERS: { id: MoveFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'locked', label: 'Locked' },
  { id: 'released', label: 'Released' },
]

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** Stacked by default, a real table row from @2xl (672 px of card). */
const CELL = '@2xl:table-cell @2xl:px-3 @2xl:py-3.5 @2xl:align-middle @2xl:first:pl-5 @2xl:last:pr-5'
const HEAD = 'px-3 py-2 text-left font-medium first:pl-5 last:pr-5'

function Row({ r }: { r: Movement }) {
  const open = useOpenContract()
  const { icon: Icon, word, tone } = KIND[r.kind]
  return (
    <tr
      role="row"
      className={cn(
        'relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t px-5 py-3.5 transition-colors duration-150 ease-out first:border-t-0 @2xl:table-row @2xl:p-0',
        'hover:bg-slate-900/[0.025] has-[:focus-visible]:bg-slate-900/[0.04] dark:hover:bg-white/[0.025] dark:has-[:focus-visible]:bg-white/[0.045]',
        RULE,
      )}
    >
      <td role="cell" className={cn(CELL, 'order-4 self-center pl-10 text-[13px] whitespace-nowrap text-muted-foreground tabular-nums @2xl:text-[13.5px]')}>
        <time dateTime={r.at}>{day.format(new Date(r.at))}</time>
      </td>
      <td role="cell" className={cn(CELL, 'order-1 min-w-0')}>
        <span className="flex items-center gap-3">
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-full', tone)} aria-hidden>
            <Icon className="size-3.5" strokeWidth={1.75} />
          </span>
          <span className="min-w-0">
            {/* The button's hit area is the whole row. */}
            <button
              type="button"
              onClick={() => open(r.contractId, r.milestoneId)}
              className="cursor-pointer rounded-sm text-left text-[14.5px] font-medium text-pretty outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              {r.milestone}
            </button>
            {r.detail && <span className="block text-xs text-muted-foreground">{r.detail}</span>}
          </span>
        </span>
      </td>
      <td role="cell" className={cn(CELL, 'order-3 col-span-2 pl-10 text-[13px] text-pretty text-muted-foreground @2xl:text-[13.5px]')}>
        <span className="@2xl:text-foreground/80">{r.contract}</span>
        {/* Beside the title when there is room for both, on its own line in a mid-width table. */}
        {r.who && (
          <span className="whitespace-nowrap @2xl:block @5xl:inline">
            <span className="@2xl:hidden @5xl:inline"> · </span>
            {r.who}
          </span>
        )}
      </td>
      <td role="cell" className={cn(CELL, 'order-2 self-center text-right text-[15px] font-medium whitespace-nowrap tabular-nums')}>
        {r.amount}
      </td>
      <td role="cell" className={cn(CELL, 'order-5')}>
        {/* Centred under its header in the table; at the right edge, below the amount, when stacked. */}
        <span className="flex justify-end @2xl:justify-center">
          <span className={cn('rounded-full px-2.5 py-1 text-xs leading-4 font-medium', tone)}>{word}</span>
        </span>
      </td>
    </tr>
  )
}

export function RecentMovementsCard({ user, data, version, className }: { user: SessionUser; data: WorkspaceData; version: Date | null; className?: string }) {
  const [filter, setFilter] = useState<MoveFilter>('all')
  const m = useMovements(data, user.role, version, filter, SHOWN)

  return (
    <section className={cn(SURFACE, '@container min-w-0 overflow-hidden', className)} aria-labelledby="overview-movements">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 pt-5 pb-4">
        <h2 id="overview-movements" className="text-sm font-medium">
          {m.title}
        </h2>
        {m.any && (
          // `contents` on a narrow card: the link stays beside the title and the filter gets its own line.
          <div className="contents @lg:flex @lg:items-center @lg:gap-x-5">
            {m.viaLedger && (
              <div className="order-last flex basis-full @lg:order-none @lg:basis-auto">
                <Segmented label="Show movements" options={FILTERS} value={filter} onChange={setFilter} />
              </div>
            )}
            <QuietLink to={m.link.to} className="text-xs">
              {m.link.label}
            </QuietLink>
          </div>
        )}
      </div>

      {m.loading ? (
        <div className={cn('space-y-3 border-t px-5 py-4', RULE)} aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : m.rows.length === 0 ? (
        <p className={cn('border-t px-5 py-5 text-sm text-muted-foreground', RULE)}>{m.any ? `Nothing ${filter} yet.` : m.empty}</p>
      ) : (
        <table role="table" aria-labelledby="overview-movements" className={cn('block w-full border-t @2xl:table', RULE)}>
          <thead role="rowgroup" className="sr-only @2xl:not-sr-only @2xl:table-header-group">
            <tr role="row" className="text-xs font-medium text-muted-foreground">
              <th role="columnheader" scope="col" className={cn(HEAD, 'w-32')}>
                Date
              </th>
              <th role="columnheader" scope="col" className={HEAD}>
                Milestone
              </th>
              <th role="columnheader" scope="col" className={HEAD}>
                Contract
              </th>
              <th role="columnheader" scope="col" className={cn(HEAD, 'w-28 text-right')}>
                Amount
              </th>
              <th role="columnheader" scope="col" className={cn(HEAD, 'w-36 text-center')}>
                Status
              </th>
            </tr>
          </thead>
          <tbody role="rowgroup" className={cn('block @2xl:table-row-group @2xl:border-t', RULE)}>
            {m.rows.map((r) => (
              <Row key={r.key} r={r} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
