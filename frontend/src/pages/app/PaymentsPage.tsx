/*
 * Payments & receipts (/app/payments): editorial header, a hairline figure strip, then one ledger.
 * A row (or its Receipt button) opens the receipt drawer. Arbitrators hold no money and get a short note.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Search } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, formatInrShort, isApiError, type LedgerTxType, type SessionUser, type WalletEntryRow } from '@/lib/api'
import { TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { plural } from './overview/model'
import { ErrorBanner, RULE, Rupees, Segmented, STROKE, SURFACE } from './overview/parts'
import { CTA, PRESS } from './workspace/press'
import { amountText, downloadCsv, ledgerRows, STATUS, walletRows, type Source, type TxRow } from './payments/model'
import { ReceiptDrawer } from './payments/ReceiptDrawer'

type Filter = 'ALL' | LedgerTxType

const PAGE = 20

const SOURCES: { id: Source; label: string }[] = [
  { id: 'ledger', label: 'Escrow ledger' },
  { id: 'wallet', label: 'My wallet' },
]

const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

const SUBTITLE: Record<SessionUser['role'], string> = {
  CLIENT: 'Every rupee you have locked, released or had refunded.',
  FREELANCER: 'Money held for you, and every payout that has reached you.',
  ARBITRATOR: 'Arbitrators decide disputes; they never hold money.',
  ADMIN: 'Every escrow movement across the platform.',
}

/* ================================================================ figures */

function Figures({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const t = escrowTotals(data.contracts)
  const held = t.locked + t.disputed
  const wallets = (data.accounts ?? []).filter((a) => a.type === 'WALLET')
  const admin = user.role === 'ADMIN'
  const figures = [
    { label: 'Total volume', paise: held + t.released + t.refunded, note: t.refunded ? `${formatInrShort(t.refunded)} refunded` : 'Everything ever locked' },
    { label: 'Held in escrow', paise: held, note: t.disputed ? `${formatInrShort(t.disputed)} under dispute` : 'Until approval or decision' },
    { label: 'Released', paise: t.released, note: user.role === 'FREELANCER' ? 'Paid out to you' : 'Paid out to freelancers' },
    admin
      ? { label: 'Member wallets', paise: wallets.reduce((s, a) => s + a.balancePaise, 0), note: plural(wallets.length, 'wallet') }
      : { label: 'Wallet balance', paise: data.wallet?.balancePaise ?? 0, note: user.role === 'CLIENT' ? 'Refunds land here' : 'Payouts land here' },
  ]
  return (
    <dl className={cn('grid grid-cols-2 border-y lg:grid-cols-4', RULE)}>
      {figures.map((f, i) => (
        <div
          key={f.label}
          className={cn('min-w-0 py-4 sm:py-5', RULE, i % 2 === 1 && 'border-l pl-4 sm:pl-6', i > 1 && 'border-t lg:border-t-0', i === 2 && 'lg:border-l lg:pl-6', i % 2 === 0 && 'pr-4')}
        >
          <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
          <dd className="mt-1.5">
            <Rupees text={formatInrShort(f.paise)} className="block text-[26px] leading-tight sm:text-[32px]" />
            <span className="mt-1 block text-xs text-muted-foreground">{f.note}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

/* ================================================================ ledger */

/** Stacked by default, a real table row from @2xl (672 px of card). */
const CELL = '@2xl:table-cell @2xl:px-3 @2xl:py-3.5 @2xl:align-middle @2xl:first:pl-5 @2xl:last:pr-5'
const HEAD = 'px-3 py-2.5 text-left font-medium first:pl-5 last:pr-5'

function Row({ r, onOpen }: { r: TxRow; onOpen: (r: TxRow) => void }) {
  const { word, tone } = STATUS[r.type]
  return (
    <tr
      role="row"
      className={cn(
        'relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t px-5 py-3.5 transition-colors duration-150 ease-out first:border-t-0 @2xl:table-row @2xl:p-0',
        'hover:bg-slate-900/[0.025] has-[:focus-visible]:bg-slate-900/[0.04] dark:hover:bg-white/[0.025] dark:has-[:focus-visible]:bg-white/[0.045]',
        RULE,
      )}
    >
      <td role="cell" className={cn(CELL, 'order-5 self-center text-[13.5px] whitespace-nowrap text-muted-foreground tabular')}>
        <time dateTime={r.createdAt}>{day.format(new Date(r.createdAt))}</time>
      </td>
      <td role="cell" className={cn(CELL, 'order-1 min-w-0')}>
        {/* The button's hit area is the whole row. */}
        <button
          type="button"
          onClick={() => onOpen(r)}
          className="cursor-pointer rounded-sm text-left text-[14.5px] font-medium text-pretty outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          {r.milestone}
        </button>
      </td>
      <td role="cell" className={cn(CELL, 'order-3 min-w-0 text-[13.5px] text-pretty text-muted-foreground')}>
        {r.contract}
      </td>
      <td role="cell" className={cn(CELL, 'order-4 self-start justify-self-end @2xl:text-center')}>
        <span className={cn('inline-block rounded-full px-2.5 py-1 text-xs leading-4 font-medium', tone)}>{word}</span>
      </td>
      <td role="cell" className={cn(CELL, 'order-2 text-right text-[14.5px] font-medium whitespace-nowrap tabular', r.signed && r.amountPaise > 0 && 'text-emerald-700 dark:text-emerald-300')}>
        {amountText(r)}
      </td>
      <td role="cell" className={cn(CELL, 'order-6 self-center justify-self-end @2xl:text-right')}>
        <Button
          variant="ghost"
          size="sm"
          className={cn(PRESS, 'relative -mr-2.5 h-8 text-[13px] text-muted-foreground')}
          aria-label={`Receipt: ${word} ${amountText(r)}, ${r.milestone}`}
          onClick={() => onOpen(r)}
        >
          Receipt
        </Button>
      </td>
    </tr>
  )
}

function Ledger({ user, data, entries, entriesError }: { user: SessionUser; data: WorkspaceData; entries: WalletEntryRow[] | null; entriesError: boolean }) {
  const hasWallet = user.role !== 'ADMIN' && entries !== null
  const [picked, setPicked] = useState<Source>('ledger')
  const source: Source = hasWallet ? picked : 'ledger'
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('ALL')
  const [limit, setLimit] = useState(PAGE)
  const [receipt, setReceipt] = useState<TxRow | null>(null)
  const [receiptOpen, setReceiptOpen] = useState(false)

  const rows = useMemo(
    () => (source === 'wallet' ? walletRows(entries ?? [], data.contracts) : ledgerRows(data.ledger ?? [], data.contracts)),
    [source, entries, data.ledger, data.contracts],
  )

  // Only statuses that have rows; a single status leaves nothing to filter.
  const present = (['FUND', 'RELEASE', 'REFUND'] as const).filter((t) => rows.some((r) => r.type === t))
  const options = [{ id: 'ALL' as Filter, label: 'All' }, ...present.map((t) => ({ id: t as Filter, label: STATUS[t].word }))]
  const active: Filter = options.some((o) => o.id === filter) && present.length > 1 ? filter : 'ALL'
  const q = query.trim().toLowerCase()
  const filtered = rows.filter((r) => (active === 'ALL' || r.type === active) && (!q || [r.milestone, r.contract, TX_LABEL[r.type], STATUS[r.type].word].some((s) => s.toLowerCase().includes(q))))

  const openReceipt = (r: TxRow) => {
    setReceipt(r)
    setReceiptOpen(true)
  }

  return (
    <section aria-label={source === 'wallet' ? 'My wallet transactions' : 'Escrow ledger transactions'}>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative w-full sm:w-auto sm:min-w-44 sm:max-w-xs sm:flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
          <input
            type="search"
            name="transaction-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(PAGE)
            }}
            placeholder="Search milestone or contract"
            aria-label="Search transactions"
            className="h-9 w-full rounded-lg border border-slate-900/[0.1] bg-white pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:border-white/[0.1] dark:bg-[#101015]"
          />
        </div>
        {present.length > 1 && (
          <Segmented
            label="Filter by status"
            options={options}
            value={active}
            onChange={(next) => {
              setFilter(next)
              setLimit(PAGE)
            }}
          />
        )}
        {hasWallet && (
          <div className="order-last sm:order-none">
            <Segmented
              label="Source"
              options={SOURCES}
              value={source}
              onChange={(next) => {
                setPicked(next)
                setLimit(PAGE)
              }}
            />
          </div>
        )}
        <Button
          variant="outline"
          className={cn(PRESS, 'ml-auto h-9 rounded-lg bg-white px-2.5 dark:bg-[#101015]')}
          disabled={filtered.length === 0}
          onClick={() => downloadCsv(filtered, source)}
          aria-label="Export CSV"
        >
          <Download strokeWidth={STROKE} aria-hidden /> <span className="hidden md:inline">Export CSV</span>
        </Button>
      </div>

      {entriesError && <p className="mt-3 text-xs text-destructive">We could not load your wallet entries.</p>}

      <div className={cn(SURFACE, '@container mt-3 overflow-hidden')}>
        {filtered.length === 0 ? (
          <div className="px-5 py-14 text-center text-sm text-muted-foreground">
            {rows.length > 0 ? (
              <>
                <p>No transaction matches.</p>
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(PRESS, 'mt-2')}
                  onClick={() => {
                    setQuery('')
                    setFilter('ALL')
                  }}
                >
                  Clear search and filter
                </Button>
              </>
            ) : source === 'wallet' && data.ledger?.length ? (
              <p>Nothing has reached your wallet yet. The escrow ledger shows what is locked and released.</p>
            ) : (
              <p>No money has moved yet. Lock a milestone to see it here.</p>
            )}
          </div>
        ) : (
          <table role="table" className="block w-full @2xl:table">
            <thead role="rowgroup" className="sr-only @2xl:not-sr-only @2xl:table-header-group">
              <tr role="row" className="text-xs font-medium text-muted-foreground">
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-32')}>
                  Date
                </th>
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-[30%]')}>
                  Milestone
                </th>
                <th role="columnheader" scope="col" className={HEAD}>
                  Contract
                </th>
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-28 text-center')}>
                  Status
                </th>
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-32 text-right')}>
                  Amount
                </th>
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-24 text-right')}>
                  <span className="sr-only">Receipt</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className={cn('block @2xl:table-row-group @2xl:border-t', RULE)}>
              {filtered.slice(0, limit).map((r) => (
                <Row key={r.id} r={r} onOpen={openReceipt} />
              ))}
            </tbody>
          </table>
        )}
      </div>

      {filtered.length > 0 && (
        <div className="mt-3 flex min-h-8 items-center justify-between text-xs text-muted-foreground tabular">
          <span>{filtered.length > limit ? `Showing ${limit} of ${filtered.length}` : plural(filtered.length, 'transaction')}</span>
          {filtered.length > limit && (
            <Button variant="ghost" size="sm" className={PRESS} onClick={() => setLimit((l) => l + PAGE)}>
              Show more
            </Button>
          )}
        </div>
      )}

      <ReceiptDrawer row={receipt} data={data} open={receiptOpen} onClose={() => setReceiptOpen(false)} />
    </section>
  )
}

/* ================================================================ page */

export default function PaymentsPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, error, refresh, lastUpdated } = useWorkspace()
  const [entries, setEntries] = useState<WalletEntryRow[] | null>(null)
  const [entriesError, setEntriesError] = useState(false)
  const holdsMoney = user.role !== 'ARBITRATOR'

  useEffect(() => {
    if (!holdsMoney || user.role === 'ADMIN') return
    let alive = true
    api.wallet
      .entries()
      .then((rows) => {
        if (!alive) return
        setEntries(rows)
        setEntriesError(false)
      })
      .catch((err) => {
        if (!alive) return
        if (isApiError(err) && (err.status === 403 || err.status === 404)) setEntries(null)
        else setEntriesError(true)
      })
    return () => {
      alive = false
    }
  }, [holdsMoney, user.role, lastUpdated])

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy>
        <div className="space-y-2">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">Payments &amp; Receipts</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{SUBTITLE[user.role]}</p>
      </header>

      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}

      {!holdsMoney ? (
        <div className={cn('border-t py-12', RULE)}>
          <p className="max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">
            Wallets, the ledger and receipts belong to the people whose money it is. You move money only by deciding a dispute, and every decision is recorded.
          </p>
          <Button asChild className={cn(CTA, PRESS, 'mt-5')}>
            <Link to="/disputes">Open the decision queue</Link>
          </Button>
        </div>
      ) : (
        data && (
          <>
            <Figures user={user} data={data} />
            <Ledger key={user.id} user={user} data={data} entries={entries} entriesError={entriesError} />
          </>
        )
      )}
    </div>
  )
}
