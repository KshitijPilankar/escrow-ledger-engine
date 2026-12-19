import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldX,
} from 'lucide-react'
import { cn } from 'cn'
import { FilterTabs } from '@/components/filter-tabs'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  api,
  formatInr,
  formatWhen,
  formatWhenFull,
  isApiError,
  nameBook,
  type AccountRow,
  type AccountType,
  type AuditViewRow,
  type HealthStatus,
  type LedgerViewRow,
  type SessionUser,
} from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { ACCOUNT_TYPE_LABEL, auditActionLabel, TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { ActivityChart } from './ActivityChart'
import { PageHeader } from './page-header'

/* ================================================================ naming accounts without ids */

function accountName(a: Pick<AccountRow, 'type' | 'userId' | 'milestoneId'>, me: SessionUser): string {
  if (a.type === 'EXTERNAL') return 'Payment gateway (simulated)'
  if (a.type === 'ESCROW') return `Escrow · ${nameBook.milestone(a.milestoneId ?? -1) || 'a milestone'}`
  if (a.userId === me.id) return 'Your wallet'
  return `${nameBook.person(a.userId)}’s wallet`
}

/** Ledger rows carry account ids and types; name them from the accounts list, else from the contract. */
function ledgerSideName(row: LedgerViewRow, side: 'debit' | 'credit', accounts: Map<number, AccountRow>, me: SessionUser): string {
  const id = side === 'debit' ? row.debitAccountId : row.creditAccountId
  const type: AccountType = side === 'debit' ? row.debitAccountType : row.creditAccountType
  const known = accounts.get(id)
  if (known) return accountName(known, me)
  if (type === 'EXTERNAL') return 'Payment gateway (simulated)'
  if (type === 'ESCROW') return `Escrow · ${row.milestoneTitle}`
  const c = nameBook.contractRecord(row.contractId)
  const ownerId = row.type === 'RELEASE' ? c?.freelancerId : c?.clientId
  if (ownerId === me.id) return 'Your wallet'
  return ownerId !== undefined ? `${nameBook.person(ownerId)}’s wallet` : 'A member’s wallet'
}

function auditItem(row: AuditViewRow): string {
  if (row.entityType === 'MILESTONE') return nameBook.milestone(row.entityId) || 'A milestone'
  if (row.entityType === 'CONTRACT') return nameBook.contract(row.entityId) || 'A contract'
  if (row.entityType === 'DISPUTE') return 'A dispute'
  return 'An item'
}

/* ================================================================ health strip */

function HealthStrip({ health, loading, onRefresh, checkedAt }: { health: HealthStatus | null; loading: boolean; onRefresh: () => void; checkedAt: Date | null }) {
  const ok = health?.healthy ?? false
  return (
    <section
      aria-label="Ledger health"
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border p-4 shadow-xs',
        !health ? 'bg-card' : ok ? 'border-emerald-200 bg-gradient-to-r from-emerald-50 to-card' : 'border-rose-200 bg-gradient-to-r from-rose-50 to-card',
      )}
    >
      <div className="flex items-center gap-3">
        <span className={cn('grid size-10 place-items-center rounded-xl', !health ? 'bg-muted' : ok ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white')}>
          {!health ? <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden /> : ok ? <ShieldCheck className="size-5" aria-hidden /> : <ShieldX className="size-5" aria-hidden />}
        </span>
        <div>
          <p className={cn('font-heading text-lg font-medium', ok ? 'text-emerald-800' : health ? 'text-rose-800' : '')}>{!health ? 'Checking the books…' : ok ? 'Books Balanced' : 'Books need attention'}</p>
          <p className="text-xs text-muted-foreground">{checkedAt ? `Checked ${formatWhen(checkedAt)}` : 'Every rupee out is matched by a rupee in'}</p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Unbalanced transactions</dt>
          <dd className="font-heading text-lg font-medium tabular">{health ? health.unbalancedTransactions : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Accounts that don’t match</dt>
          <dd className="font-heading text-lg font-medium tabular">{health ? health.mismatchedAccounts : '—'}</dd>
        </div>
      </dl>
      <Button variant="outline" size="sm" className="ml-auto h-8 bg-card" onClick={onRefresh} disabled={loading}>
        <RefreshCw className={cn(loading && 'animate-spin')} aria-hidden /> Refresh
      </Button>
    </section>
  )
}

/* ================================================================ accounts */

type AccountFilter = 'ALL' | 'WALLET' | 'ESCROW'

function AccountsCard({ accounts, user }: { accounts: AccountRow[]; user: SessionUser }) {
  const [filter, setFilter] = useState<AccountFilter>('ALL')
  const [showEmpty, setShowEmpty] = useState(false)
  const ofType = accounts.filter((a) => filter === 'ALL' || a.type === filter)
  // Every closed milestone leaves an empty escrow account behind; your own wallet always shows.
  const isEmpty = (a: AccountRow) => a.balancePaise === 0 && a.userId !== user.id
  const empty = ofType.filter(isEmpty).length
  const rows = showEmpty ? ofType : ofType.filter((a) => !isEmpty(a))
  const sum = accounts.reduce((s, a) => s + a.balancePaise, 0)
  const order: Record<AccountType, number> = { EXTERNAL: 0, ESCROW: 1, WALLET: 2 }
  const sorted = [...rows].sort((a, b) => Number(isEmpty(a)) - Number(isEmpty(b)) || order[a.type] - order[b.type] || b.balancePaise - a.balancePaise)

  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="accounts-title">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 sm:flex-1">
          <h2 id="accounts-title" className="text-base font-medium">
            Accounts &amp; balances
          </h2>
          <p className="text-xs text-muted-foreground">
            {user.role === 'ADMIN' ? (
              <>
                All accounts sum to <strong className={cn('tabular', sum === 0 ? 'text-emerald-700' : 'text-rose-700')}>{formatInr(sum)}</strong>. The gateway goes negative by exactly what it paid in.
              </>
            ) : (
              'Your wallet and the escrow accounts of your milestones.'
            )}
          </p>
        </div>
        <div className="inline-grid shrink-0 grid-cols-3 gap-0.5 self-start rounded-lg bg-muted p-0.5 sm:self-center" role="radiogroup" aria-label="Account type">
          {(['ALL', 'WALLET', 'ESCROW'] as const).map((f) => (
            <button
              key={f}
              role="radio"
              aria-checked={filter === f}
              onClick={() => setFilter(f)}
              className={cn('relative rounded-md px-3 py-1 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring/50', filter === f ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
            >
              {filter === f && <motion.span layoutId="acct-filter" transition={GLIDE} className="absolute inset-0 rounded-md bg-card shadow-sm ring-1 ring-border dark:bg-white/10" />}
              <span className="relative">{f === 'ALL' ? 'All' : f === 'WALLET' ? 'Wallets' : 'Escrow'}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">Account</th>
              <th className="hidden px-4 py-2 font-medium sm:table-cell">Type</th>
              <th className="px-4 py-2 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sorted.map((a) => (
              <tr key={a.id} className="hover:bg-muted/40">
                <td className="px-4 py-2.5 font-medium">
                  <span className="line-clamp-2 break-words" title={accountName(a, user)}>{accountName(a, user)}</span>
                </td>
                <td className="hidden px-4 py-2.5 whitespace-nowrap sm:table-cell">
                  <StatusPill tone={a.type === 'ESCROW' ? 'primary' : a.type === 'WALLET' ? 'success' : 'neutral'}>{ACCOUNT_TYPE_LABEL[a.type]}</StatusPill>
                </td>
                <td className={cn('px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular', a.balancePaise < 0 && 'text-rose-700')}>{formatInr(a.balancePaise)}</td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                  {empty > 0 ? 'No account of this kind holds money right now.' : 'No accounts of this kind yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {empty > 0 && (
        <label className="flex items-center gap-2 border-t px-4 py-3 text-sm">
          <Switch checked={showEmpty} onCheckedChange={setShowEmpty} />
          Show empty accounts <span className="text-muted-foreground tabular">({empty})</span>
        </label>
      )}
    </section>
  )
}

/* ================================================================ money trail */

function MoneyTrail({ ledger, accounts, user }: { ledger: LedgerViewRow[]; accounts: AccountRow[]; user: SessionUser }) {
  const [accounting, setAccounting] = useState(false)
  const nameContracts = new Set(ledger.map((r) => r.contractId)).size > 1
  const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const rows = useMemo(() => [...ledger].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [ledger])

  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="trail-title">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
        <div className="min-w-0 sm:flex-1">
          <h2 id="trail-title" className="text-base font-medium">
            Money trail
          </h2>
          <p className="text-xs text-muted-foreground">Every movement of money, newest first.</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-sm font-medium">
          <Switch checked={accounting} onCheckedChange={setAccounting} />
          Show from and to
        </label>
      </div>
      {/* Phones get a stacked list; the table needs at least 640 px. */}
      <ul className="divide-y md:hidden">
        {rows.map((r) => (
          <li key={r.transactionId} className="space-y-2 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <StatusPill tone={r.type === 'FUND' ? 'primary' : r.type === 'RELEASE' ? 'success' : 'danger'}>{TX_LABEL[r.type]}</StatusPill>
              <span className="text-sm font-semibold whitespace-nowrap tabular">{formatInr(r.amountPaise)}</span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium break-words">{r.milestoneTitle}</p>
              {accounting && (
                <p className="mt-0.5 text-xs break-words">
                  <span className="text-muted-foreground">From</span> {ledgerSideName(r, 'debit', byId, user)} <span className="text-muted-foreground">to</span> {ledgerSideName(r, 'credit', byId, user)}
                </p>
              )}
              <p className="mt-0.5 text-xs text-muted-foreground" title={formatWhenFull(r.createdAt)}>
                {formatWhen(r.createdAt)} · {nameBook.user(r.actorId, 'Platform (auto)')}
              </p>
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted-foreground">No money has moved yet.</li>}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-4 py-2 font-medium">What happened</th>
              <th className="px-4 py-2 font-medium">Milestone</th>
              {accounting && <th className="px-4 py-2 font-medium">From</th>}
              {accounting && <th className="px-4 py-2 font-medium">To</th>}
              <th className="px-4 py-2 font-medium">By</th>
              <th className="px-4 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.transactionId} className="hover:bg-muted/40">
                <td className="px-4 py-2.5 whitespace-nowrap text-muted-foreground" title={formatWhenFull(r.createdAt)}>
                  {formatWhen(r.createdAt)}
                </td>
                <td className="px-4 py-2.5">
                  <StatusPill tone={r.type === 'FUND' ? 'primary' : r.type === 'RELEASE' ? 'success' : 'danger'}>{TX_LABEL[r.type]}</StatusPill>
                </td>
                <td className="px-4 py-2.5">
                  <p className="line-clamp-2 font-medium" title={nameBook.contract(r.contractId)}>{r.milestoneTitle}</p>
                  {nameContracts && <p className="line-clamp-1 text-xs text-muted-foreground">{nameBook.contract(r.contractId)}</p>}
                </td>
                {accounting && <td className="px-4 py-2.5">{ledgerSideName(r, 'debit', byId, user)}</td>}
                {accounting && <td className="px-4 py-2.5">{ledgerSideName(r, 'credit', byId, user)}</td>}
                <td className="px-4 py-2.5 whitespace-nowrap">{nameBook.user(r.actorId, 'Platform (auto)')}</td>
                <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular">{formatInr(r.amountPaise)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={accounting ? 7 : 5} className="px-4 py-10 text-center text-muted-foreground">
                  No money has moved yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/* ================================================================ audit trail (3 s polling, patched in place) */

/** One grid for every audit row, so people, events and statuses line up down the page. */
const AUDIT_GRID = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-4 md:grid-cols-[8rem_10rem_minmax(0,1fr)_17rem] md:items-center'

// `names` is only a change signal: nameBook fills when the workspace loads, after the first poll may have rendered.
const AuditRow = memo(function AuditRow({ row, fresh }: { row: AuditViewRow; fresh: boolean; names: object | null }) {
  return (
    <motion.li
      initial={fresh ? { backgroundColor: 'rgba(59,91,230,0.10)' } : false}
      animate={{ backgroundColor: 'rgba(59,91,230,0)' }}
      transition={{ duration: 2 }}
      className={cn(AUDIT_GRID, 'py-2.5 text-sm')}
    >
      <span className="order-2 text-right text-xs text-muted-foreground md:order-none md:text-left" title={formatWhenFull(row.createdAt)}>
        {formatWhen(row.createdAt)}
      </span>
      <span className="order-1 truncate font-medium md:order-none">{nameBook.user(row.actorId, 'Platform (auto)')}</span>
      <span className="order-3 col-span-2 min-w-0 md:order-none md:col-span-1">
        {auditActionLabel(row.action)} <span className="text-muted-foreground">· {auditItem(row)}</span>
      </span>
      {(row.fromStatus || row.toStatus) && (
        <span className="order-4 col-span-2 flex flex-wrap items-center gap-1.5 md:order-none md:col-span-1">
          {row.fromStatus && <StatusPill status={row.fromStatus} className="h-5" />}
          {row.fromStatus && row.toStatus && <ArrowRight className="size-3 text-muted-foreground" aria-label="to" />}
          {row.toStatus && <StatusPill status={row.toStatus} className="h-5" />}
        </span>
      )}
    </motion.li>
  )
})

function sameIds(a: AuditViewRow[], b: AuditViewRow[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i].id !== b[i].id || a[i].toStatus !== b[i].toStatus) return false
  return true
}

interface AuditFeed {
  rows: AuditViewRow[] | null
  freshIds: Set<number>
  error: string
}

/** Lives at page level so the trail keeps up to date whichever tab is showing. */
function useAuditFeed(enabled: boolean): AuditFeed {
  const [rows, setRows] = useState<AuditViewRow[] | null>(null)
  const [error, setError] = useState('')
  const seen = useRef<Set<number> | null>(null)
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set())

  const poll = useCallback(async () => {
    try {
      const next = await api.inspector.audit()
      const sorted = [...next].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      setRows((prev) => {
        if (prev && sameIds(prev, sorted)) return prev // nothing new: keep identity, no re-render
        if (prev) {
          // Reuse existing row objects so memoised rows (and any text selection in them) stay put.
          const byId = new Map(prev.map((r) => [r.id, r]))
          return sorted.map((r) => byId.get(r.id) ?? r)
        }
        return sorted
      })
      if (seen.current) {
        const added = sorted.filter((r) => !seen.current!.has(r.id)).map((r) => r.id)
        if (added.length) setFreshIds(new Set(added))
      }
      seen.current = new Set(sorted.map((r) => r.id))
      setError('')
    } catch (err) {
      if (!(isApiError(err) && err.code === 'WRITES_LOCKED')) setError(err instanceof Error ? err.message : 'Could not load the audit trail.')
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    let alive = true
    const tick = async () => {
      if (document.visibilityState === 'visible') await poll()
      if (alive) timer = window.setTimeout(tick, 3000)
    }
    void tick()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [enabled, poll])

  return { rows, freshIds, error }
}

const AUDIT_PAGE = 50

function AuditTrail({ feed: { rows, freshIds, error }, names }: { feed: AuditFeed; names: object | null }) {
  const [limit, setLimit] = useState(AUDIT_PAGE)
  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="audit-title">
      <div className="border-b p-4">
        <h2 id="audit-title" className="flex items-center gap-2 text-base font-medium">
          Audit trail
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
            </span>
            Live
          </span>
        </h2>
        <p className="text-xs text-muted-foreground">Who changed what, and from which state to which.</p>
      </div>
      {error && <p className="px-4 pt-3 text-sm text-destructive">{error}</p>}
      {!rows ? (
        <div className="space-y-2 p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>
      ) : (
        <>
          <div className={cn(AUDIT_GRID, 'hidden border-b bg-muted/40 py-2 text-xs font-medium text-muted-foreground md:grid')} aria-hidden>
            <span>When</span>
            <span>Who</span>
            <span>What happened</span>
            <span>Status change</span>
          </div>
          <ol className="divide-y" aria-live="polite" aria-relevant="additions">
            {rows.slice(0, limit).map((r) => (
              <AuditRow key={r.id} row={r} fresh={freshIds.has(r.id)} names={names} />
            ))}
          </ol>
          {rows.length > limit && (
            <div className="flex items-center justify-between border-t px-4 py-3 text-xs text-muted-foreground">
              Showing {limit} of {rows.length}
              <Button size="sm" variant="ghost" className="h-8" onClick={() => setLimit((l) => l + AUDIT_PAGE)}>
                Show more
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/* ================================================================ page */

type InspectorTab = 'accounts' | 'trail' | 'audit'

export default function Inspector() {
  const { user } = useSession() as { user: SessionUser }
  const { data } = useWorkspace()
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null)
  const [ledger, setLedger] = useState<LedgerViewRow[] | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tab, setTab] = useState<InspectorTab>('accounts')
  const audit = useAuditFeed(user.role !== 'ARBITRATOR')
  const isAdmin = user.role === 'ADMIN'

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [acc, led, hl] = await Promise.all([api.inspector.accounts(), api.inspector.ledger(), isAdmin ? api.inspector.health() : Promise.resolve(null)])
      setAccounts(acc)
      setLedger(led)
      nameBook.absorb(led)
      if (hl) {
        setHealth(hl)
        setCheckedAt(new Date())
      }
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the inspector.')
    } finally {
      setLoading(false)
    }
  }, [isAdmin])

  useEffect(() => {
    if (user.role !== 'ARBITRATOR') void load()
  }, [load, user.role])

  if (user.role === 'ARBITRATOR') {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Accounts and records" title="Ledger Inspector" />
        <div className="rounded-2xl border bg-card p-10 text-center shadow-xs">
          <BookOpenCheck className="mx-auto size-7 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-lg font-medium">The inspector is for account holders</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Arbitrators decide disputes but don’t hold money, so there are no balances to inspect.</p>
          <Button asChild className="mt-5 h-9 rounded-full">
            <Link to="/disputes">Open the dispute queue</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-medium sm:text-3xl">Ledger Inspector</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isAdmin ? 'Every account, every rupee, every state change on the platform.' : 'Your accounts, your money trail and your audit history.'}
          </p>
        </div>
        {!isAdmin && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 bg-card" onClick={() => void load()} disabled={loading}>
                <RefreshCw className={cn(loading && 'animate-spin')} aria-hidden /> Refresh
              </Button>
            </TooltipTrigger>
            <TooltipContent>Re-read accounts and the money trail</TooltipContent>
          </Tooltip>
        )}
      </div>

      {isAdmin && <HealthStrip health={health} loading={loading} onRefresh={() => void load()} checkedAt={checkedAt} />}

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle className="size-4" aria-hidden /> {error}
        </p>
      )}

      <FilterTabs
        id="inspector"
        label="Inspector sections"
        tabs={[
          { key: 'accounts', label: 'Accounts' },
          { key: 'trail', label: 'Money trail' },
          { key: 'audit', label: 'Audit trail' },
        ]}
        value={tab}
        onChange={setTab}
      />

      <div role="tabpanel" aria-labelledby={`inspector-tab-${tab}`} className="space-y-6">
        {tab === 'audit' ? (
          <>
            <ActivityChart rows={audit.rows} />
            <AuditTrail feed={audit} names={data} />
          </>
        ) : !ledger || !accounts ? (
          <Skeleton className="h-72 rounded-2xl" />
        ) : tab === 'accounts' ? (
          <AccountsCard accounts={accounts} user={user} />
        ) : (
          <MoneyTrail ledger={ledger} accounts={accounts} user={user} />
        )}
      </div>
    </div>
  )
}
