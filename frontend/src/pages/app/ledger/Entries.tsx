/*
 * The journal: toolbar, then one card of entries. Each entry is two lines (debit leg over credit leg),
 * so an amount sits in exactly one of the two money columns on each line. A row opens the drawer.
 */
import { useRef, useState } from 'react'
import { BookOpen, ChevronRight, Download, RefreshCw, Search, SearchX, ShieldCheck, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from 'cn'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { formatInrShort, type LedgerTxType } from '@/lib/api'
import { RULE, Segmented, STROKE, SURFACE } from '../overview/parts'
import { stamp, STATUS } from '../payments/model'
import { CTA, PRESS } from '../workspace/press'
import { EntryDrawer, StatusBadge } from './EntryDrawer'
import { downloadLedgerCsv, legLabel, matches, type Entry } from './model'

type Filter = 'ALL' | LedgerTxType

const PAGE = 20
const TYPES = ['FUND', 'RELEASE', 'REFUND', 'PAYOUT'] as const
const HEAD = 'px-3 py-2.5 text-left text-xs font-medium text-muted-foreground first:pl-5 last:pr-5'
const CELL = 'px-3 py-3.5 align-top first:pl-5 last:pr-5'
const HOVER = 'transition-colors duration-150 ease-out hover:bg-slate-50/80 has-[:focus-visible]:bg-slate-900/[0.04] dark:hover:bg-white/[0.03] dark:has-[:focus-visible]:bg-white/[0.045]'
const OUTLINE = 'h-9 rounded-lg bg-white px-2.5 dark:bg-[#101015]'

function Dash({ label }: { label: string }) {
  return (
    <span className="text-muted-foreground" aria-label={label}>
      —
    </span>
  )
}

function Leg({ side, account }: { side: 'Dr' | 'Cr'; account: string }) {
  return (
    <span className="flex min-w-0 items-baseline gap-2">
      <abbr title={side === 'Dr' ? 'Debit' : 'Credit'} className="w-4 shrink-0 text-[11px] font-medium text-muted-foreground no-underline">
        {side}
      </abbr>
      <span className="min-w-0 truncate" title={account}>
        {legLabel(account)}
      </span>
    </span>
  )
}

/** The button's hit area is the whole row. */
function Opener({ entry, onOpen, className }: { entry: Entry; onOpen: (e: Entry) => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(entry)}
      aria-label={`${STATUS[entry.type].word} ${formatInrShort(entry.amountPaise)}, ${entry.milestone}. View entry`}
      className={cn('cursor-pointer rounded-sm text-left outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring/50', className)}
    >
      {entry.milestone}
    </button>
  )
}

export interface PickedAccount {
  id: number
  label: string
}

const CHEVRON = 'pointer-events-none absolute top-1/2 right-1 size-4 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100'

export function Entries({
  entries,
  verify,
  account,
  onClearAccount,
}: {
  entries: Entry[]
  verify: { admin: boolean; busy: boolean; run: () => void }
  account: PickedAccount | null
  onClearAccount: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('ALL')
  const [limit, setLimit] = useState(PAGE)
  const [picked, setPicked] = useState<Entry | null>(null)
  const [open, setOpen] = useState(false)
  const opener = useRef<HTMLElement | null>(null)

  const present = TYPES.filter((t) => entries.some((e) => e.type === t))
  const options = [{ id: 'ALL' as Filter, label: 'All' }, ...present.map((t) => ({ id: t as Filter, label: STATUS[t].word }))]
  const active: Filter = present.some((t) => t === filter) ? filter : 'ALL'
  const q = query.trim().toLowerCase()
  const filtered = entries.filter(
    (e) => (!account || e.debitId === account.id || e.creditId === account.id) && (active === 'ALL' || e.type === active) && (!q || matches(e, q)),
  )
  const visible = filtered.slice(0, limit)
  const narrowed = q !== '' || active !== 'ALL' || account !== null

  const reset = () => {
    setQuery('')
    setFilter('ALL')
    setLimit(PAGE)
    onClearAccount()
  }
  const openEntry = (e: Entry) => {
    opener.current = document.activeElement as HTMLElement | null
    setPicked(e)
    setOpen(true)
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative w-full sm:w-auto sm:min-w-44 sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
          <input
            type="search"
            name="ledger-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(PAGE)
            }}
            placeholder="Reference, contract or account"
            aria-label="Search ledger entries"
            className="h-9 w-full rounded-lg border border-slate-900/[0.1] bg-white pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:border-white/[0.1] dark:bg-[#101015]"
          />
        </div>
        {present.length > 1 && (
          <Segmented
            label="Filter by entry type"
            options={options}
            value={active}
            onChange={(next) => {
              setFilter(next)
              setLimit(PAGE)
            }}
          />
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" className={cn(PRESS, OUTLINE)} disabled={verify.busy} onClick={verify.run} aria-label={verify.admin ? 'Verify integrity' : 'Refresh ledger'}>
            {verify.admin && !verify.busy ? <ShieldCheck strokeWidth={STROKE} aria-hidden /> : <RefreshCw strokeWidth={STROKE} className={cn(verify.busy && 'animate-spin')} aria-hidden />}
            <span className="hidden md:inline">{verify.admin ? (verify.busy ? 'Verifying…' : 'Verify integrity') : 'Refresh'}</span>
          </Button>
          <Button variant="outline" className={cn(PRESS, OUTLINE)} disabled={filtered.length === 0} onClick={() => downloadLedgerCsv(filtered)} aria-label="Export CSV">
            <Download strokeWidth={STROKE} aria-hidden /> <span className="hidden md:inline">Export CSV</span>
          </Button>
        </div>
      </div>

      <div className={cn(SURFACE, '@container mt-3 overflow-hidden')}>
        {account && (
          <div className={cn('flex items-center justify-between gap-3 border-b bg-slate-50/70 py-1.5 pr-2.5 pl-5 text-xs dark:bg-white/[0.02]', RULE)}>
            <p className="flex min-w-0 items-center gap-1 text-muted-foreground" title={account.label}>
              <span className="min-w-0 truncate">
                Account: <span className="font-medium text-foreground">{account.label}</span>
              </span>
              <button
                type="button"
                onClick={onClearAccount}
                aria-label={`Remove account filter: ${account.label}`}
                className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-md outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <X className="size-3.5" strokeWidth={STROKE} aria-hidden />
              </button>
            </p>
            <Button variant="ghost" size="sm" className={PRESS} onClick={onClearAccount} aria-label={`Clear account filter: ${account.label}`}>
              Clear
            </Button>
          </div>
        )}
        {filtered.length === 0 ? (
          entries.length > 0 ? (
            <EmptyState
              icon={SearchX}
              title="No matching ledger entries"
              line="Clear the account or status filter to view all entries."
              action={
                <Button className={cn(CTA, PRESS)} onClick={reset}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={BookOpen}
              title="No entries yet"
              line="No money has moved yet. Lock a milestone to see it here."
              action={
                <Button asChild className={cn(CTA, PRESS)}>
                  <Link to="/contracts">Go to contracts</Link>
                </Button>
              }
            />
          )
        ) : (
          <>
            {/* Fixed layout: column widths stay put whatever the filter leaves. */}
            <table className="hidden w-full table-fixed text-[13.5px] @4xl:table">
              <thead>
                <tr>
                  <th scope="col" className={cn(HEAD, 'w-44')}>
                    Date
                  </th>
                  <th scope="col" className={HEAD}>
                    Entry / Account
                  </th>
                  <th scope="col" className={cn(HEAD, 'w-[31%]')}>
                    Contract / Milestone
                  </th>
                  <th scope="col" className={cn(HEAD, 'w-24 text-right')}>
                    Debit
                  </th>
                  <th scope="col" className={cn(HEAD, 'w-24 text-right')}>
                    Credit
                  </th>
                  <th scope="col" className={cn(HEAD, 'w-28 text-center')}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className={cn('transition-opacity duration-150', verify.busy && 'opacity-60')}>
                {visible.map((e) => {
                  const at = stamp(e.createdAt)
                  const amount = formatInrShort(e.amountPaise)
                  return (
                    <tr key={e.id} className={cn('group relative border-t', RULE, HOVER)}>
                      <td className={cn(CELL, 'whitespace-nowrap tabular')}>
                        <time dateTime={e.createdAt}>
                          <span className="block leading-6">{at.day}</span>
                          <span className="block text-xs leading-6 text-muted-foreground">
                            {at.time}
                            {e.reference && <span className="ml-2 font-mono text-[11px]">{e.reference}</span>}
                          </span>
                        </time>
                      </td>
                      <td className={cn(CELL, 'leading-6')}>
                        <Leg side="Dr" account={e.debit} />
                        <Leg side="Cr" account={e.credit} />
                      </td>
                      <td className={cn(CELL, 'leading-6')}>
                        <Opener entry={e} onOpen={openEntry} className="block w-full font-medium text-pretty" />
                        <span className="block text-pretty text-muted-foreground">
                          {e.contract}
                        </span>
                      </td>
                      <td className={cn(CELL, 'text-right leading-6 font-medium whitespace-nowrap tabular')}>
                        <span className="block">{amount}</span>
                        <span className="block">
                          <Dash label="no debit" />
                        </span>
                      </td>
                      <td className={cn(CELL, 'text-right leading-6 font-medium whitespace-nowrap tabular')}>
                        <span className="block">
                          <Dash label="no credit" />
                        </span>
                        <span className="block">{amount}</span>
                      </td>
                      <td className={cn(CELL, 'text-center align-middle')}>
                        <StatusBadge type={e.type} />
                        <ChevronRight className={CHEVRON} strokeWidth={STROKE} aria-hidden />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <ul className={cn('transition-opacity duration-150 @4xl:hidden', verify.busy && 'opacity-60')}>
              {visible.map((e) => {
                const at = stamp(e.createdAt)
                const amount = formatInrShort(e.amountPaise)
                return (
                  <li key={e.id} className={cn('relative border-t px-5 py-3.5 text-[13.5px] first:border-t-0', RULE, HOVER)}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Opener entry={e} onOpen={openEntry} className="block text-[14.5px] font-medium text-pretty" />
                        <p className="text-pretty text-muted-foreground">{e.contract}</p>
                      </div>
                      <StatusBadge type={e.type} />
                    </div>
                    <div className="mt-2 space-y-0.5 tabular">
                      {(['Dr', 'Cr'] as const).map((side) => (
                        <div key={side} className="flex items-baseline justify-between gap-3">
                          <Leg side={side} account={side === 'Dr' ? e.debit : e.credit} />
                          <span className="shrink-0 font-medium">{amount}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground tabular">
                      {at.day} · {at.time}
                      {e.reference && <span className="ml-2 font-mono text-[11px]">{e.reference}</span>}
                    </p>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {entries.length > 0 && (
          <div className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t px-5 py-1.5 text-xs text-muted-foreground tabular', RULE)}>
            <span role="status">
              {narrowed || visible.length < entries.length ? `Showing ${visible.length} of ` : ''}
              {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            </span>
            <div className="-mr-2.5 flex items-center gap-1">
              {/* An account filter on its own is cleared from the strip above. */}
              {(q !== '' || active !== 'ALL') && filtered.length > 0 && (
                <Button variant="ghost" size="sm" className={PRESS} onClick={reset}>
                  Reset filters
                </Button>
              )}
              {filtered.length > limit && (
                <Button variant="ghost" size="sm" className={PRESS} onClick={() => setLimit((l) => l + PAGE)}>
                  Show more
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <EntryDrawer entry={picked} open={open} onClose={() => setOpen(false)} returnFocus={opener} />
    </>
  )
}
