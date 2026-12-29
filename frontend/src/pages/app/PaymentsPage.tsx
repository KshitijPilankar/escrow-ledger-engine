/*
 * Payments & receipts (/app/payments): editorial header, a hairline figure strip, then one ledger.
 * A row (or its Receipt button) opens the receipt drawer. Arbitrators hold no money and get a short note.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, FileText, ReceiptText, Search } from 'lucide-react'
import { cn } from 'cn'
import { EmptyState } from '@/components/empty-state'
import { OdometerAmount } from '@/components/motion/OdometerAmount'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, formatInrShort, isApiError, type LedgerTxType, type SessionUser, type WalletEntryRow } from '@/lib/api'
import { TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { plural } from './overview/model'
import { DIVIDE, ErrorBanner, RULE, Segmented, STROKE, SURFACE } from './overview/parts'
import { CTA, PRESS } from './workspace/press'
import { amountText, downloadCsv, ledgerRows, stamp, STATUS, walletRows, type Source, type TxRow } from './payments/model'
import { ReceiptDrawer } from './payments/ReceiptDrawer'
import { WithdrawDialog } from './payments/WithdrawDialog'

type Filter = 'ALL' | LedgerTxType

const PAGE = 20

const SOURCES: { id: Source; label: string }[] = [
  { id: 'ledger', label: 'Escrow ledger' },
  { id: 'wallet', label: 'My wallet' },
]

const SUBTITLE: Record<SessionUser['role'], string> = {
  CLIENT: 'Every rupee you have locked, released or had refunded.',
  FREELANCER: 'Money held for you, and every payout that has reached you.',
  ARBITRATOR: 'Arbitrators decide disputes; they never hold money.',
  ADMIN: 'Every escrow movement across the platform.',
}

/* ================================================================ figures */

function Figures({ user, data, onWithdraw }: { user: SessionUser; data: WorkspaceData; onWithdraw?: () => void }) {
  const t = escrowTotals(data.contracts)
  const held = t.locked + t.disputed
  const wallets = (data.accounts ?? []).filter((a) => a.type === 'WALLET')
  const admin = user.role === 'ADMIN'
  const figures = [
    { label: 'Total funded', paise: held + t.released + t.refunded, note: 'Locked across all contracts' },
    { label: 'Held in escrow', paise: held, note: t.disputed ? `${formatInrShort(t.disputed)} under dispute` : 'Until approval or decision' },
    { label: 'Released', paise: t.released, note: user.role === 'FREELANCER' ? 'Paid out to you' : 'Paid out to freelancers' },
    admin
      ? { label: 'Member wallets', paise: wallets.reduce((s, a) => s + a.balancePaise, 0), note: plural(wallets.length, 'wallet') }
      : { label: 'Wallet balance', paise: data.wallet?.balancePaise ?? 0, note: user.role === 'CLIENT' ? 'Refunds land here' : 'Payouts land here', withdraw: onWithdraw },
  ]
  return (
    <section aria-label="Balances" className={SURFACE}>
      <dl className={cn('grid divide-y md:grid-cols-4 md:divide-x md:divide-y-0', DIVIDE)}>
        {figures.map((f) => (
          <div key={f.label} className="relative min-w-0 px-5 py-4 sm:py-5">
            <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
            <dd className="mt-1.5">
              <OdometerAmount paise={f.paise} short serif className="block text-[26px] leading-tight lg:text-[32px]" />
              <span className="mt-1 block text-xs text-muted-foreground">{f.note}</span>
              {f.withdraw && (
                <Button size="sm" className={cn(CTA, PRESS, 'absolute top-3 right-3 h-8 rounded-lg px-3')} disabled={f.paise <= 0} onClick={f.withdraw}>
                  Withdraw
                </Button>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/* ================================================================ ledger */

/** Stacked by default, a real table row from @2xl (672 px of card). The reference joins the time from @4xl. */
const CELL = '@2xl:table-cell @2xl:px-3 @2xl:py-3.5 @2xl:align-middle @2xl:first:pl-5 @2xl:last:pr-5'
const HEAD = 'px-3 py-2.5 text-left font-medium first:pl-5 last:pr-5'

function Row({ r, onOpen }: { r: TxRow; onOpen: (r: TxRow) => void }) {
  const { word, tone } = STATUS[r.type]
  const at = stamp(r.createdAt)
  return (
    <tr
      role="row"
      className={cn(
        'relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 border-t px-5 py-3.5 transition-colors duration-150 ease-out first:border-t-0 @2xl:table-row @2xl:p-0',
        'hover:bg-slate-50/80 has-[:focus-visible]:bg-slate-900/[0.04] dark:hover:bg-white/[0.03] dark:has-[:focus-visible]:bg-white/[0.045]',
        RULE,
      )}
    >
      <td role="cell" className={cn(CELL, 'order-5 self-center text-[13.5px] whitespace-nowrap text-muted-foreground tabular')}>
        <time dateTime={r.createdAt}>
          <span className="block">{at.day}</span>
          <span className="block text-xs">
            {at.time}
            {r.reference && (
              <>
                <span className="hidden @4xl:inline"> · </span>
                <span className="block font-mono text-[11px] @4xl:inline">{r.reference}</span>
              </>
            )}
          </span>
        </time>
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
          className={cn(PRESS, 'relative -mr-2.5 h-8 gap-1.5 text-[13px] text-muted-foreground hover:bg-slate-900/[0.05] hover:text-foreground dark:hover:bg-white/[0.08]')}
          aria-label={`Receipt: ${word} ${amountText(r)}, ${r.milestone}`}
          onClick={() => onOpen(r)}
        >
          <FileText className="size-[13px]" strokeWidth={STROKE} aria-hidden />
          Receipt
        </Button>
      </td>
    </tr>
  )
}

function Ledger({ user, data, entries, entriesError }: { user: SessionUser; data: WorkspaceData; entries: WalletEntryRow[] | null; entriesError: boolean }) {
  // Decided by role, not by whether entries have arrived, so the tab bar never pops in late.
  const hasWallet = user.role !== 'ADMIN'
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

  // Only statuses that have rows; a single status leaves nothing to filter. The control then stays in
  // place but invisible (sized from the ledger), so nothing around it moves between views.
  const typesIn = (list: { type: LedgerTxType }[]) => (['FUND', 'RELEASE', 'REFUND', 'PAYOUT'] as const).filter((t) => list.some((r) => r.type === t))
  const present = typesIn(rows)
  const filterable = present.length > 1
  const options = [{ id: 'ALL' as Filter, label: 'All' }, ...(filterable ? present : typesIn(data.ledger ?? [])).map((t) => ({ id: t as Filter, label: STATUS[t].word }))]
  const active: Filter = filterable && present.some((t) => t === filter) ? filter : 'ALL'
  const q = query.trim().toLowerCase()
  const filtered = rows.filter((r) => (active === 'ALL' || r.type === active) && (!q || [r.milestone, r.contract, TX_LABEL[r.type], STATUS[r.type].word].some((s) => s.toLowerCase().includes(q))))

  const narrowed = q !== '' || active !== 'ALL'
  const shown = Math.min(limit, filtered.length)
  const reset = () => {
    setQuery('')
    setFilter('ALL')
    setLimit(PAGE)
  }

  const openReceipt = (r: TxRow) => {
    setReceipt(r)
    setReceiptOpen(true)
  }

  const view = (
    <>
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
        {options.length > 2 && (
          <div className={cn(!filterable && 'invisible')}>
            <Segmented
              label="Filter by status"
              options={options}
              value={active}
              onChange={(next) => {
                setFilter(next)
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
          <EmptyState
            icon={rows.length > 0 ? Search : ReceiptText}
            title={rows.length > 0 ? 'No transaction matches' : 'No transactions yet'}
            line={
              rows.length > 0
                ? 'Nothing fits this search and status.'
                : source === 'wallet' && data.ledger?.length
                  ? 'Nothing has reached your wallet yet. The escrow ledger shows what is locked.'
                  : 'Money shows up here once a milestone is locked.'
            }
            action={
              rows.length > 0 ? (
                <Button className={cn(CTA, PRESS)} onClick={reset}>
                  Reset filters
                </Button>
              ) : (
                <Button asChild className={cn(CTA, PRESS)}>
                  <Link to="/contracts">Go to contracts</Link>
                </Button>
              )
            }
          />
        ) : (
          <table role="table" className="block w-full @2xl:table">
            <thead role="rowgroup" className="sr-only @2xl:not-sr-only @2xl:table-header-group">
              <tr role="row" className="text-xs font-medium text-muted-foreground">
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-32 @4xl:w-52')}>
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
                <th role="columnheader" scope="col" className={cn(HEAD, 'w-28 text-right')}>
                  Receipt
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
        {rows.length > 0 && (
          <div className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t px-5 py-1.5 text-xs text-muted-foreground tabular', RULE)}>
            <span role="status">
              Showing {narrowed || filtered.length > limit ? `${shown} of ${plural(rows.length, 'transaction')}` : plural(rows.length, 'transaction')}
            </span>
            <div className="-mr-2.5 flex items-center gap-1">
              {narrowed && (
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
    </>
  )

  return (
    <section aria-label={source === 'wallet' ? 'My wallet transactions' : 'Escrow ledger transactions'}>
      {hasWallet ? (
        <Tabs
          value={source}
          onValueChange={(next) => {
            setPicked(next as Source)
            setLimit(PAGE)
          }}
          className="gap-4"
        >
          <TabsList variant="line" aria-label="Transaction source" className={'w-full justify-start gap-6 border-b border-slate-900/[0.1] p-0 group-data-horizontal/tabs:h-10 dark:border-white/[0.1]'}>
            {SOURCES.map((s) => (
              <TabsTrigger key={s.id} value={s.id} className="h-full flex-none rounded-none px-0 group-data-horizontal/tabs:after:bottom-[-1px]">
                {s.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={source}>{view}</TabsContent>
        </Tabs>
      ) : (
        view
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
  const canWithdraw = user.role === 'CLIENT' || user.role === 'FREELANCER'
  const [withdrawing, setWithdrawing] = useState(false)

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
    <div data-page="payments" className="space-y-6">
      <header data-tour="page-header">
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
            <Figures user={user} data={data} onWithdraw={canWithdraw ? () => setWithdrawing(true) : undefined} />
            {withdrawing && <WithdrawDialog onClose={() => setWithdrawing(false)} onDone={() => void refresh()} />}
            <Ledger key={user.id} user={user} data={data} entries={entries} entriesError={entriesError} />
          </>
        )
      )}
    </div>
  )
}
