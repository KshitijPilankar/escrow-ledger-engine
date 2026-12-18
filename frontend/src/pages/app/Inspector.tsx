import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FlaskConical,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  Zap,
} from 'lucide-react'
import { cn } from 'cn'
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
  getCsrfToken,
  isApiError,
  nameBook,
  refreshSession,
  uuid,
  type AccountRow,
  type AccountType,
  type AuditViewRow,
  type ContractDetail,
  type HealthStatus,
  type LedgerViewRow,
  type MilestoneResponse,
  type SessionUser,
} from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { DEV_ACCOUNTS, useDevMode } from '@/lib/dev'
import { ACCOUNT_TYPE_LABEL, auditActionLabel, TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { ActivityChart } from './ActivityChart'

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
          <p className="text-xs text-muted-foreground">{checkedAt ? `Checked ${formatWhen(checkedAt)}` : 'Every debit matched by a credit'}</p>
        </div>
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Unbalanced transactions</dt>
          <dd className="font-heading text-lg font-medium tabular">{health ? health.unbalancedTransactions : '—'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Balance drift</dt>
          <dd className="font-heading text-lg font-medium tabular">{health ? health.mismatchedAccounts : '—'}</dd>
        </div>
      </dl>
      <Button variant="outline" size="sm" className="ml-auto h-8 bg-card" onClick={onRefresh} disabled={loading}>
        <RefreshCw className={cn(loading && 'animate-spin')} aria-hidden /> Refresh
      </Button>
    </section>
  )
}

/* ================================================================ dev: concurrency stress demo */

interface RaceResult {
  outcomes: ('ok' | 'blocked' | 'error')[]
  succeeded: number
  blocked: number
  errors: number
  driftPaise: number
  ms: number
  milestoneTitle: string
}

async function rawLogin(email: string, password: string): Promise<string> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw new Error('The seeded client account could not sign in. Is the dev profile running?')
  const body = (await res.json()) as { csrfToken: string }
  return body.csrfToken
}

/** Ten approvals, ten distinct idempotency keys, fired together. Bypasses the client's de-duplication on purpose. */
async function fireTen(milestoneId: number, csrf: string): Promise<('ok' | 'blocked' | 'error')[]> {
  const shots = Array.from({ length: 10 }, () =>
    fetch(`/api/milestones/${milestoneId}/approve`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': uuid() },
      body: '{}',
    })
      .then((r) => (r.ok ? 'ok' : r.status === 409 || r.status === 422 ? 'blocked' : 'error') as 'ok' | 'blocked' | 'error')
      .catch(() => 'error' as const),
  )
  return Promise.all(shots)
}

function ConcurrencyDemo({ user, candidates, onDone, setPaused }: { user: SessionUser; candidates: { contract: ContractDetail; m: MilestoneResponse }[]; onDone: () => void; setPaused: (p: boolean) => void }) {
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<RaceResult | null>(null)
  const [error, setError] = useState('')
  const target = candidates[0]
  const asAdmin = user.role === 'ADMIN'
  const clientAcct = DEV_ACCOUNTS.find((a) => a.role === 'CLIENT')!
  const adminAcct = DEV_ACCOUNTS.find((a) => a.role === 'ADMIN')!

  async function run() {
    if (!target) return
    setRunning(true)
    setError('')
    setResult(null)
    setPaused(true)
    const started = performance.now()
    try {
      let outcomes: ('ok' | 'blocked' | 'error')[]
      if (asAdmin) {
        const clientCsrf = await rawLogin(clientAcct.email, clientAcct.password)
        try {
          outcomes = await fireTen(target.m.id, clientCsrf)
        } finally {
          // Always hand the session back to the admin, even if the race itself failed.
          await rawLogin(adminAcct.email, adminAcct.password)
        }
      } else {
        outcomes = await fireTen(target.m.id, getCsrfToken())
      }
      const ms = Math.round(performance.now() - started)
      // Pick up the fresh CSRF token (admin path) and re-read the ledger for this milestone.
      await refreshSession()
      const ledger = await api.inspector.ledger()
      const released = ledger.filter((r) => r.milestoneId === target.m.id && r.type === 'RELEASE').reduce((s, r) => s + r.amountPaise, 0)
      const succeeded = outcomes.filter((o) => o === 'ok').length
      setResult({
        outcomes,
        succeeded,
        blocked: outcomes.filter((o) => o === 'blocked').length,
        errors: outcomes.filter((o) => o === 'error').length,
        driftPaise: released - target.m.amountPaise,
        ms,
        milestoneTitle: target.m.title,
      })
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The demo could not run.')
      void refreshSession().catch(() => undefined)
    } finally {
      setPaused(false)
      setRunning(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-dashed border-amber-300 bg-card shadow-xs dark:border-amber-400/30" aria-labelledby="race-title">
      <div className="flex flex-wrap items-start gap-4 bg-amber-50/60 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
          <FlaskConical className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-wider text-amber-800">DEV ONLY · CONCURRENCY STRESS DEMO</p>
          <h2 id="race-title" className="mt-0.5 text-base font-medium">
            Fire 10 approvals at the same instant
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {target ? (
              <>
                Target: <strong className="text-foreground">{target.m.title}</strong> in “{target.contract.title}” ({formatInr(target.m.amountPaise)}). Ten parallel requests, ten different
                idempotency keys. Row locks must let exactly one through.
                {asAdmin && <> Runs as {target.contract.clientName} (only the client may approve), then signs you back in as {user.fullName}.</>}
              </>
            ) : (
              'Needs a milestone in “Submitted” that the seeded client can approve. Upload a deliverable as the freelancer first.'
            )}
          </p>
        </div>
        <Button onClick={run} disabled={running || !target} className="h-9">
          {running ? <Loader2 className="animate-spin" aria-hidden /> : <Zap aria-hidden />} Simulate 10 Concurrent Approvals
        </Button>
      </div>
      <AnimatePresence>
        {(result || error) && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t">
            {error ? (
              <p role="alert" className="flex items-center gap-2 p-5 text-sm text-destructive">
                <AlertTriangle className="size-4" aria-hidden /> {error}
              </p>
            ) : result ? (
              <div className="grid gap-5 p-5 md:grid-cols-[auto_1fr]">
                <div className="grid grid-cols-5 gap-1.5" aria-label="Request outcomes">
                  {result.outcomes.map((o, i) => (
                    <motion.span
                      key={i}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: i * 0.04, type: 'spring', stiffness: 400, damping: 18 }}
                      className={cn(
                        'grid size-9 place-items-center rounded-lg text-xs font-semibold',
                        o === 'ok' ? 'bg-emerald-500 text-white' : o === 'blocked' ? 'bg-slate-100 text-slate-600 ring-1 ring-slate-200' : 'bg-rose-100 text-rose-700',
                      )}
                      title={o === 'ok' ? 'Released' : o === 'blocked' ? 'Safely blocked' : 'Failed'}
                    >
                      {o === 'ok' ? <CheckCircle2 className="size-4" aria-hidden /> : <ShieldCheck className="size-4" aria-hidden />}
                    </motion.span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Succeeded</p>
                    <p className="font-heading text-2xl font-medium text-emerald-700 tabular">{result.succeeded}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Safely blocked</p>
                    <p className="font-heading text-2xl font-medium tabular">{result.blocked}</p>
                  </div>
                  {result.errors > 0 && (
                    <div>
                      <p className="text-xs text-muted-foreground">Other errors</p>
                      <p className="font-heading text-2xl font-medium text-rose-700 tabular">{result.errors}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-muted-foreground">Ledger drift</p>
                    <p className={cn('font-heading text-2xl font-medium tabular', result.driftPaise === 0 ? 'text-emerald-700' : 'text-rose-700')}>{formatInr(result.driftPaise)}</p>
                  </div>
                  <p className="basis-full text-xs text-muted-foreground">
                    “{result.milestoneTitle}” was paid {result.succeeded === 1 ? 'exactly once' : `${result.succeeded} times`} in {result.ms} ms. Drift compares the released amount in the ledger with
                    the milestone amount.
                  </p>
                </div>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/* ================================================================ accounts */

type AccountFilter = 'ALL' | 'WALLET' | 'ESCROW'

function AccountsCard({ accounts, user }: { accounts: AccountRow[]; user: SessionUser }) {
  const [filter, setFilter] = useState<AccountFilter>('ALL')
  const rows = accounts.filter((a) => filter === 'ALL' || a.type === filter)
  const sum = accounts.reduce((s, a) => s + a.balancePaise, 0)
  const order: Record<AccountType, number> = { EXTERNAL: 0, ESCROW: 1, WALLET: 2 }
  const sorted = [...rows].sort((a, b) => order[a.type] - order[b.type] || b.balancePaise - a.balancePaise)

  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="accounts-title">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <div className="min-w-0 flex-1">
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
        <div className="inline-grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5" role="radiogroup" aria-label="Account type">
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
      <div className="max-h-96 overflow-auto">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-popover/95 text-left text-xs text-muted-foreground backdrop-blur">
            <tr>
              <th className="px-4 py-2 font-medium">Account</th>
              <th className="px-4 py-2 font-medium">Type</th>
              <th className="px-4 py-2 text-right font-medium">Balance</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {sorted.map((a) => (
              <tr key={a.id} className="hover:bg-muted/40">
                <td className="px-4 py-2.5 font-medium">
                  <span className="line-clamp-2 break-words" title={accountName(a, user)}>{accountName(a, user)}</span>
                </td>
                <td className="px-4 py-2.5 whitespace-nowrap">
                  <StatusPill tone={a.type === 'ESCROW' ? 'primary' : a.type === 'WALLET' ? 'success' : 'neutral'}>{ACCOUNT_TYPE_LABEL[a.type]}</StatusPill>
                </td>
                <td className={cn('px-4 py-2.5 text-right font-semibold whitespace-nowrap tabular', a.balancePaise < 0 && 'text-rose-700')}>{formatInr(a.balancePaise)}</td>
              </tr>
            ))}
            {sorted.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">
                  No accounts of this kind yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/* ================================================================ money trail */

function MoneyTrail({ ledger, accounts, user }: { ledger: LedgerViewRow[]; accounts: AccountRow[]; user: SessionUser }) {
  const [accounting, setAccounting] = useState(false)
  const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts])
  const rows = useMemo(() => [...ledger].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [ledger])

  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="trail-title">
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <div className="min-w-0 flex-1">
          <h2 id="trail-title" className="text-base font-medium">
            Money trail
          </h2>
          <p className="text-xs text-muted-foreground">Every movement, newest first. Each is one debit and one credit of the same amount.</p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={accounting} onCheckedChange={setAccounting} />
          Show accounting columns
        </label>
      </div>
      <div className="max-h-[28rem] overflow-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 bg-popover/95 text-left text-xs text-muted-foreground backdrop-blur">
            <tr>
              <th className="px-4 py-2 font-medium">When</th>
              <th className="px-4 py-2 font-medium">What happened</th>
              <th className="px-4 py-2 font-medium">Milestone</th>
              {accounting && <th className="px-4 py-2 font-medium">Debit (money out of)</th>}
              {accounting && <th className="px-4 py-2 font-medium">Credit (money into)</th>}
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
                <td className="max-w-56 px-4 py-2.5">
                  <p className="truncate font-medium">{r.milestoneTitle}</p>
                  <p className="truncate text-xs text-muted-foreground">{nameBook.contract(r.contractId)}</p>
                </td>
                {accounting && <td className="px-4 py-2.5 text-rose-700">{ledgerSideName(r, 'debit', byId, user)}</td>}
                {accounting && <td className="px-4 py-2.5 text-emerald-700">{ledgerSideName(r, 'credit', byId, user)}</td>}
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

// `names` is only a change signal: nameBook fills when the workspace loads, after the first poll may have rendered.
const AuditRow = memo(function AuditRow({ row, fresh }: { row: AuditViewRow; fresh: boolean; names: object | null }) {
  return (
    <motion.li
      initial={fresh ? { backgroundColor: 'rgba(59,91,230,0.10)' } : false}
      animate={{ backgroundColor: 'rgba(59,91,230,0)' }}
      transition={{ duration: 2 }}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm"
    >
      <span className="w-28 shrink-0 text-xs text-muted-foreground" title={formatWhenFull(row.createdAt)}>
        {formatWhen(row.createdAt)}
      </span>
      <span className="w-32 shrink-0 truncate font-medium">{nameBook.user(row.actorId, 'Platform (auto)')}</span>
      {/* The basis makes the status pills wrap below before the action text gets squeezed. */}
      <span className="min-w-0 flex-1 basis-48">
        {auditActionLabel(row.action)} <span className="text-muted-foreground">· {auditItem(row)}</span>
      </span>
      {(row.fromStatus || row.toStatus) && (
        <span className="flex items-center gap-1.5">
          {row.fromStatus && <StatusPill status={row.fromStatus} className="h-5 text-[11px]" />}
          {row.fromStatus && row.toStatus && <ArrowRight className="size-3 text-muted-foreground" aria-hidden />}
          {row.toStatus && <StatusPill status={row.toStatus} className="h-5 text-[11px]" />}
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

function AuditTrail({ paused, names, onRows }: { paused: boolean; names: object | null; onRows: (rows: AuditViewRow[]) => void }) {
  const [rows, setRows] = useState<AuditViewRow[] | null>(null)
  const [error, setError] = useState('')
  const seen = useRef<Set<number> | null>(null)
  const [freshIds, setFreshIds] = useState<Set<number>>(new Set())
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  const poll = useCallback(async () => {
    try {
      const next = await api.inspector.audit()
      const sorted = [...next].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      onRows(next)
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
  }, [onRows])

  useEffect(() => {
    let timer: number | undefined
    let alive = true
    const tick = async () => {
      if (!pausedRef.current && document.visibilityState === 'visible') await poll()
      if (alive) timer = window.setTimeout(tick, 3000)
    }
    void tick()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [poll])

  return (
    <section className="min-w-0 rounded-2xl border bg-card shadow-xs" aria-labelledby="audit-title">
      <div className="flex items-center gap-3 border-b p-4">
        <div className="min-w-0 flex-1">
          <h2 id="audit-title" className="flex items-center gap-2 text-base font-medium">
            Audit trail
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
              </span>
              {paused ? 'Paused' : 'Live · every 3 s'}
            </span>
          </h2>
          <p className="text-xs text-muted-foreground">Who changed what, and from which state to which.</p>
        </div>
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
        <ol className="max-h-[28rem] divide-y overflow-y-auto" aria-live="polite" aria-relevant="additions">
          {rows.map((r) => (
            <AuditRow key={r.id} row={r} fresh={freshIds.has(r.id)} names={names} />
          ))}
        </ol>
      )}
    </section>
  )
}

/* ================================================================ page */

export default function Inspector() {
  const { user } = useSession() as { user: SessionUser }
  const { data, refresh: refreshWorkspace } = useWorkspace()
  const dev = useDevMode()
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null)
  const [ledger, setLedger] = useState<LedgerViewRow[] | null>(null)
  const [health, setHealth] = useState<HealthStatus | null>(null)
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paused, setPaused] = useState(false)
  const [auditRows, setAuditRows] = useState<AuditViewRow[] | null>(null)
  // Polls return a fresh array every 3 s; only hand the chart a new one when the set of events changed.
  const onAuditRows = useCallback((next: AuditViewRow[]) => {
    setAuditRows((prev) => (prev && prev.length === next.length && prev.every((r, i) => r.id === next[i].id) ? prev : next))
  }, [])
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

  const candidates = useMemo(() => {
    if (!data || !dev || (user.role !== 'ADMIN' && user.role !== 'CLIENT')) return []
    const seededClient = DEV_ACCOUNTS.find((a) => a.role === 'CLIENT')!.name
    const seededAdmin = DEV_ACCOUNTS.find((a) => a.role === 'ADMIN')!.email
    if (isAdmin && user.email !== seededAdmin) return []
    return data.contracts.flatMap((contract) =>
      contract.milestones
        .filter((m) => m.status === 'SUBMITTED')
        .filter(() => (isAdmin ? contract.clientName === seededClient : contract.clientId === user.id))
        .map((m) => ({ contract, m })),
    )
  }, [data, dev, user, isAdmin])

  if (user.role === 'ARBITRATOR') {
    return (
      <div className="mx-auto max-w-lg rounded-2xl border bg-card p-8 text-center shadow-xs">
        <BookOpenCheck className="mx-auto size-8 text-muted-foreground" aria-hidden />
        <h1 className="mt-3 text-xl font-medium">The inspector is for account holders</h1>
        <p className="mt-2 text-sm text-muted-foreground">Arbitrators decide disputes but don’t hold money, so there are no balances to inspect. Your queue is in the workspace.</p>
        <Button asChild className="mt-5 h-9">
          <Link to="/dashboard">Open the dispute queue</Link>
        </Button>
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

      <ActivityChart rows={auditRows} />

      {dev && (isAdmin || user.role === 'CLIENT') && (
        <ConcurrencyDemo
          user={user}
          candidates={candidates}
          setPaused={setPaused}
          onDone={() => {
            void load()
            void refreshWorkspace()
          }}
        />
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        {accounts ? <AccountsCard accounts={accounts} user={user} /> : <Skeleton className="h-72 rounded-2xl" />}
        <AuditTrail paused={paused} names={data} onRows={onAuditRows} />
      </div>
      {ledger && accounts ? <MoneyTrail ledger={ledger} accounts={accounts} user={user} /> : <Skeleton className="h-72 rounded-2xl" />}
    </div>
  )
}
