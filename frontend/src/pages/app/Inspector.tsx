/*
 * Ledger Inspector (/app/inspector): editorial header, a hairline integrity strip, then the journal,
 * the accounts and the audit trail. Arbitrators hold no money and get a short note.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { cn } from 'cn'
import { OdometerAmount } from '@/components/motion/OdometerAmount'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, nameBook, type AccountRow, type HealthStatus, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { Accounts } from './ledger/Accounts'
import { AuditTrail, useAuditFeed } from './ledger/AuditTrail'
import { Entries, type PickedAccount } from './ledger/Entries'
import { ledgerEntries, type Entry } from './ledger/model'
import { DIVIDE, ErrorBanner, RULE, Rupees, SURFACE } from './overview/parts'
import { CTA, PRESS } from './workspace/press'

type View = 'entries' | 'accounts' | 'audit'

const VIEWS: { id: View; label: string }[] = [
  { id: 'entries', label: 'Entries' },
  { id: 'accounts', label: 'Accounts' },
  { id: 'audit', label: 'Audit trail' },
]

const TITLE = 'editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]'

/* ================================================================ figures */

function Figures({ entries, drift, health, admin }: { entries: Entry[]; drift: number; health: HealthStatus | null; admin: boolean }) {
  const moved = entries.reduce((s, e) => s + e.amountPaise, 0)
  const broken = health !== null && !health.healthy
  const figures: { label: string; value?: string; paise?: number; bad?: boolean; note: string }[] = [
    { label: 'Total entries', value: String(entries.length), note: `${entries.length * 2} legs posted` },
    { label: 'Total debits', paise: moved, note: 'Source accounts' },
    { label: 'Total credits', paise: moved, note: 'Destination accounts' },
    {
      label: 'Net drift',
      paise: drift,
      bad: broken || drift !== 0,
      note: !admin
        ? 'Balanced'
        : !health
          ? 'Checking the books…'
          : health.healthy
            ? 'Balanced'
            : `${health.unbalancedTransactions} unbalanced · ${health.mismatchedAccounts} mismatched`,
    },
  ]
  return (
    <section aria-label="Ledger integrity" className={SURFACE}>
      <dl className={cn('grid divide-y md:grid-cols-4 md:divide-x md:divide-y-0', DIVIDE)}>
        {figures.map((f) => (
          <div key={f.label} data-tour={f.label === 'Net drift' ? 'net-drift' : undefined} className="min-w-0 px-5 py-4 sm:py-5">
            <dt className="text-xs font-medium text-muted-foreground">{f.label}</dt>
            <dd className="mt-1.5">
              {f.paise === undefined ? (
                <Rupees text={f.value ?? ''} className="block text-[26px] leading-tight lg:text-[32px]" />
              ) : (
                <OdometerAmount paise={f.paise} short serif className={cn('block text-[26px] leading-tight lg:text-[32px]', f.bad && 'text-rose-700 dark:text-rose-300')} />
              )}
              <span className="mt-1 block text-xs text-muted-foreground">{f.note}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

/* ================================================================ page */

// The last read, so coming back to the page shows it at once while it is read again.
let cache: { userId: number; accounts: AccountRow[]; ledger: LedgerViewRow[]; health: HealthStatus | null } | null = null

export default function Inspector() {
  const { user } = useSession() as { user: SessionUser }
  const { data } = useWorkspace()
  const cached = cache?.userId === user.id ? cache : null
  const [accounts, setAccounts] = useState<AccountRow[] | null>(cached?.accounts ?? null)
  const [ledger, setLedger] = useState<LedgerViewRow[] | null>(cached?.ledger ?? null)
  const [health, setHealth] = useState<HealthStatus | null>(cached?.health ?? null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('entries')
  const [account, setAccount] = useState<PickedAccount | null>(null)
  // Bumped on every pick from Accounts, so Entries starts again with only that account applied.
  const [picks, setPicks] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const holdsMoney = user.role !== 'ARBITRATOR'
  const isAdmin = user.role === 'ADMIN'
  const audit = useAuditFeed(holdsMoney, user.id)

  /** Re-reads the books. Returns the health check (admin only), or undefined if the read failed. */
  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [acc, led, hl] = await Promise.all([api.inspector.accounts(), api.inspector.ledger(), isAdmin ? api.inspector.health() : Promise.resolve(null)])
      setAccounts(acc)
      nameBook.absorb(led)
      setLedger(led)
      setHealth(hl)
      setError('')
      cache = { userId: user.id, accounts: acc, ledger: led, health: hl }
      return hl
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the inspector.')
      return undefined
    } finally {
      setLoading(false)
    }
  }, [isAdmin, user.id])

  useEffect(() => {
    if (holdsMoney) void load()
  }, [load, holdsMoney])

  /** `report` announces the health check's verdict; a plain refresh only says it happened. */
  const reread = async (report: boolean) => {
    setRefreshing(true)
    // Held for half a second at least, so a fast read still shows that something happened.
    const [hl] = await Promise.all([load(), audit.refresh(), new Promise((done) => window.setTimeout(done, 500))])
    setRefreshing(false)
    if (hl === undefined) return
    if (!report || !hl) toast.success('Ledger refreshed')
    else if (hl.healthy) toast.success('Books balanced')
    else toast.error('Books need attention', { description: `${hl.unbalancedTransactions} unbalanced transactions, ${hl.mismatchedAccounts} mismatched accounts.` })
  }

  // `data` is a dependency because names and references fill in when the workspace arrives.
  const entries = useMemo(() => (ledger && accounts && data ? ledgerEntries(ledger, accounts, data.contracts, user) : null), [ledger, accounts, data, user])

  if (!holdsMoney) {
    return (
      <div data-page="ledger" className="space-y-6">
        <header>
          <h1 className={TITLE}>Ledger Inspector</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">Arbitrators decide disputes; they never hold money.</p>
        </header>
        <div className={cn('border-t py-12', RULE)}>
          <p className="max-w-md text-sm leading-relaxed text-pretty text-muted-foreground">There are no balances or entries of yours to inspect. Every decision you make is recorded against the case.</p>
          <Button asChild className={cn(CTA, PRESS, 'mt-5')}>
            <Link to="/disputes">Open the decision queue</Link>
          </Button>
        </div>
      </div>
    )
  }

  const drift = isAdmin ? (accounts ?? []).reduce((s, a) => s + a.balancePaise, 0) : 0

  return (
    <div data-page="ledger" className="space-y-6">
      <header>
        <h1 className={TITLE}>Ledger Inspector</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Double-entry escrow and wallet ledger</p>
      </header>

      {error && <ErrorBanner error={error} onRetry={() => void load()} />}

      {!entries || !accounts ? (
        !error && (
          <div className="space-y-6" aria-busy>
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-96 rounded-2xl" />
          </div>
        )
      ) : (
        <>
          <Figures entries={entries} drift={drift} health={health} admin={isAdmin} />
          <Tabs value={view} onValueChange={(next) => setView(next as View)} className="gap-4">
            <TabsList variant="line" aria-label="Inspector views" className="w-full justify-start gap-6 border-b border-slate-900/[0.1] p-0 group-data-horizontal/tabs:h-10 dark:border-white/[0.1]">
              {VIEWS.map((v) => (
                <TabsTrigger key={v.id} value={v.id} className="h-full flex-none rounded-none px-0 group-data-horizontal/tabs:after:bottom-[-1px]">
                  {v.label}
                </TabsTrigger>
              ))}
            </TabsList>
            {/* Entries stay mounted so search and filter survive a look at another view. */}
            <TabsContent value="entries" forceMount className="data-[state=inactive]:hidden">
              <Entries key={picks} entries={entries} account={account} onClearAccount={() => setAccount(null)} verify={{ admin: isAdmin, busy: refreshing || loading, run: () => void reread(true) }} />
            </TabsContent>
            <TabsContent value="accounts">
              <Accounts
                accounts={accounts}
                entries={entries}
                contracts={data?.contracts ?? []}
                user={user}
                busy={refreshing}
                onOpen={(next) => {
                  setAccount(next)
                  setPicks((n) => n + 1)
                  setView('entries')
                }}
              />
            </TabsContent>
            <TabsContent value="audit">
              <AuditTrail feed={audit} names={data} busy={refreshing} onRefresh={() => void reread(false)} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  )
}
