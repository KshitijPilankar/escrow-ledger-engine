import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Download, Landmark, Lock, Scale, Search, Undo2, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  api,
  formatInr,
  formatInrSigned,
  formatRelative,
  formatWhenFull,
  isApiError,
  type ContractDetail,
  type LedgerTxType,
  type MilestoneResponse,
  type SessionUser,
  type WalletEntryRow,
} from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { ACCOUNT_TYPE_LABEL, TX_LABEL } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { escrowTotals, useWorkspace, type WorkspaceData } from '@/lib/workspace'
import { PageHeader } from './page-header'
import { useActions } from './workspace/actions'

type Source = 'wallet' | 'ledger'
type TypeFilter = 'ALL' | LedgerTxType

/** One row of the history table, whichever source it came from. */
interface TxRow {
  id: string
  type: LedgerTxType
  milestoneId: number
  milestone: string
  contract: string
  /** Signed for wallet entries (− left the wallet); unsigned for ledger rows. */
  amountPaise: number
  signed: boolean
  from: string
  to: string
  createdAt: string
}

const TX_ICON: Record<LedgerTxType, typeof ArrowDownLeft> = { FUND: Lock, RELEASE: ArrowUpRight, REFUND: Undo2 }
const TX_TONE: Record<LedgerTxType, string> = {
  FUND: 'bg-accent text-accent-foreground',
  RELEASE: 'bg-emerald-50 text-emerald-700',
  REFUND: 'bg-rose-50 text-rose-700',
}

function contractIndex(contracts: ContractDetail[]) {
  const byMilestone = new Map<number, { contract: ContractDetail; milestone: MilestoneResponse }>()
  for (const c of contracts) for (const m of c.milestones) byMilestone.set(m.id, { contract: c, milestone: m })
  return byMilestone
}

function csvEscape(v: string | number): string {
  const s = String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Local time as "2026-12-13 18:05": readable, and spreadsheets still sort it as a date. */
function csvDate(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function downloadCsv(rows: TxRow[], source: Source) {
  const header = ['Date', 'Type', 'Milestone', 'Contract', 'From', 'To', 'Amount (INR)']
  const lines = rows.map((r) => [csvDate(r.createdAt), TX_LABEL[r.type], r.milestone, r.contract, r.from, r.to, (r.amountPaise / 100).toFixed(2)].map(csvEscape).join(','))
  // BOM so spreadsheet apps read ₹ and names as UTF-8.
  const blob = new Blob(['﻿' + [header.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const d = new Date()
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  a.download = `milestone-escrow-${source === 'wallet' ? 'wallet' : 'ledger'}-${day}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast.success('CSV downloaded', { description: `${rows.length} transaction${rows.length === 1 ? '' : 's'}` })
}

/* ================================================================ wallet summary */

/** Money is never cut short: long amounts step down in size instead. */
function moneySize(paise: number): string {
  const length = formatInr(paise).length
  return length <= 14 ? 'text-[1.6rem]' : length <= 17 ? 'text-[1.3rem]' : 'text-base'
}

function WalletSummaryCard({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const t = escrowTotals(data.contracts)
  const isAdmin = user.role === 'ADMIN'
  const accounts = data.accounts ?? []
  const wallets = accounts.filter((a) => a.type === 'WALLET')
  const balance = isAdmin ? wallets.reduce((s, a) => s + a.balancePaise, 0) : (data.wallet?.balancePaise ?? 0)
  const tiles = [
    {
      label: isAdmin ? 'Member wallets' : 'Wallet balance',
      paise: balance,
      icon: Wallet,
      note: user.role === 'CLIENT' ? 'Refunds and reclaims land here' : user.role === 'FREELANCER' ? 'Every release lands here, in full' : `${wallets.length} wallets on the platform`,
    },
    { label: user.role === 'FREELANCER' ? 'Locked for you' : 'Locked in escrow', paise: t.locked + t.disputed, icon: Landmark, note: 'Held until approval or decision' },
    { label: user.role === 'FREELANCER' ? 'Released to you' : 'Released', paise: t.released, icon: ArrowUpRight, note: 'Paid out to freelancers' },
    { label: user.role === 'CLIENT' ? 'Refunded to you' : 'Refunded', paise: t.refunded, icon: Undo2, note: 'Returned to clients' },
  ]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((x, i) => (
        <motion.div
          key={x.label}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.04 * i, duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="flex min-w-0 flex-col rounded-2xl border bg-card p-5 shadow-xs"
        >
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <x.icon className="size-4" aria-hidden /> {x.label}
          </p>
          <AnimatedInr paise={x.paise} className={cn('mt-4 block leading-tight font-medium tracking-[-0.025em] tabular', moneySize(x.paise))} />
          <p className="mt-1 text-xs text-muted-foreground">{x.note}</p>
        </motion.div>
      ))}
    </div>
  )
}

/* ================================================================ history */

function History({ user, data, entries, entriesError }: { user: SessionUser; data: WorkspaceData; entries: WalletEntryRow[] | null; entriesError: boolean }) {
  const hasWallet = entries !== null && user.role !== 'ADMIN'
  const [picked, setSource] = useState<Source | null>(null)
  const [query, setQuery] = useState('')
  const [type, setType] = useState<TypeFilter>('ALL')
  const [limit, setLimit] = useState(20)
  const index = useMemo(() => contractIndex(data.contracts), [data.contracts])
  // A client's wallet stays empty until something is refunded, so open on whichever list has rows.
  const effectiveSource: Source = !hasWallet ? 'ledger' : (picked ?? (entries?.length ? 'wallet' : 'ledger'))
  // With one contract its name would repeat on every row, so it moves to the hover title.
  const nameContracts = data.contracts.length > 1

  const rows = useMemo<TxRow[]>(() => {
    if (effectiveSource === 'wallet') {
      return (entries ?? []).map((e) => {
        const hit = index.get(e.milestoneId)
        return {
          id: `w-${e.transactionId}-${e.milestoneId}`,
          type: e.transactionType,
          milestoneId: e.milestoneId,
          milestone: e.milestoneTitle,
          contract: hit?.contract.title ?? '',
          amountPaise: e.amountPaise,
          signed: true,
          from: e.amountPaise < 0 ? 'Wallet' : 'Escrow',
          to: e.amountPaise < 0 ? 'Escrow' : 'Wallet',
          createdAt: e.createdAt,
        }
      })
    }
    return [...(data.ledger ?? [])]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
      .map((r) => ({
        id: `l-${r.transactionId}`,
        type: r.type,
        milestoneId: r.milestoneId,
        milestone: r.milestoneTitle,
        contract: data.contracts.find((c) => c.id === r.contractId)?.title ?? '',
        amountPaise: r.amountPaise,
        signed: false,
        from: ACCOUNT_TYPE_LABEL[r.debitAccountType],
        to: ACCOUNT_TYPE_LABEL[r.creditAccountType],
        createdAt: r.createdAt,
      }))
  }, [effectiveSource, entries, data.ledger, data.contracts, index])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => (type === 'ALL' || r.type === type) && (!q || [r.milestone, r.contract, TX_LABEL[r.type]].some((s) => s.toLowerCase().includes(q))))
  }, [rows, query, type])

  return (
    <section className="rounded-2xl border bg-card shadow-xs" aria-labelledby="history-title">
      <div className="flex flex-wrap items-center gap-3 border-b p-5">
        <h2 id="history-title" className="mr-auto text-base font-medium">
          Transaction history
        </h2>
        {hasWallet && (
          <div className="inline-grid grid-cols-2 gap-0.5 rounded-full bg-muted p-0.5 text-xs" role="radiogroup" aria-label="Source">
            {(
              [
                ['wallet', 'My wallet'],
                ['ledger', 'Escrow ledger'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={effectiveSource === k}
                onClick={() => {
                  setSource(k)
                  setLimit(20)
                }}
                className={cn('relative rounded-full px-3 py-1.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring/50', effectiveSource === k ? 'text-foreground' : 'text-muted-foreground')}
              >
                {effectiveSource === k && <motion.span layoutId="source-pill" transition={GLIDE} className="absolute inset-0 rounded-full bg-card shadow-sm ring-1 ring-border dark:bg-white/10" />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
        )}
        <Button size="sm" variant="outline" className="h-8 rounded-full" disabled={filtered.length === 0} onClick={() => downloadCsv(filtered, effectiveSource)}>
          <Download aria-hidden /> Download CSV
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 px-5 pt-4">
        <div className="relative min-w-56 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search milestone or contract" aria-label="Search transactions" className="h-9 rounded-full pl-9" />
        </div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Type">
          {(['ALL', 'FUND', 'RELEASE', 'REFUND'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={type === t}
              onClick={() => setType(t)}
              className={cn('h-8 rounded-full border px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50', type === t ? 'border-foreground bg-foreground text-background' : 'bg-card text-muted-foreground hover:text-foreground')}
            >
              {t === 'ALL' ? 'All' : t === 'FUND' ? 'Locked' : t === 'RELEASE' ? 'Released' : 'Refunded'}
            </button>
          ))}
        </div>
      </div>

      {entriesError && effectiveSource === 'wallet' && <p className="px-5 pt-3 text-xs text-destructive">We could not load your wallet entries. Showing what we have.</p>}

      {filtered.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">{rows.length > 0 ? 'No transaction matches these filters.' : effectiveSource === 'wallet' && data.ledger?.length ? 'Nothing has reached your wallet yet. The escrow ledger shows what is locked and released.' : 'No money has moved yet. Lock a milestone to see it here.'}</p>
      ) : (
        <>
          <div className="mt-3 hidden grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_7.5rem_9.5rem] gap-4 border-y bg-muted/40 px-5 py-2 text-xs text-muted-foreground md:grid">
            <span>Description</span>
            <span>Route</span>
            <span>Date</span>
            <span className="text-right">Amount</span>
          </div>
          <ul className="divide-y">
            {filtered.slice(0, limit).map((r) => {
              const Icon = TX_ICON[r.type]
              return (
                <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)_7.5rem_9.5rem]">
                  <div className="flex min-w-0 items-center gap-3">
                    {/* A refund that lands in your own wallet is good news, so it gets the positive tone. */}
                    <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', r.signed && r.amountPaise > 0 ? TX_TONE.RELEASE : TX_TONE[r.type])}>
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm font-medium" title={r.contract || undefined}>{r.milestone}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {TX_LABEL[r.type]}
                        {nameContracts && r.contract ? ` · ${r.contract}` : ''}
                      </span>
                    </span>
                  </div>
                  <span className="order-last col-span-2 truncate pl-11 text-xs text-muted-foreground md:order-none md:col-span-1 md:pl-0">
                    {r.from} → {r.to}
                    <span className="md:hidden"> · {formatRelative(r.createdAt)}</span>
                  </span>
                  <span className="hidden text-xs text-muted-foreground md:block" title={formatWhenFull(r.createdAt)}>
                    {formatRelative(r.createdAt)}
                  </span>
                  <span className={cn('text-right text-sm font-medium whitespace-nowrap tabular', r.signed && (r.amountPaise < 0 ? 'text-foreground' : 'text-emerald-700'))}>
                    {r.signed ? formatInrSigned(r.amountPaise) : formatInr(r.amountPaise)}
                  </span>
                </li>
              )
            })}
          </ul>
          <div className="flex items-center justify-between border-t px-5 py-3 text-xs text-muted-foreground">
            <span>
              Showing {Math.min(limit, filtered.length)} of {filtered.length}
            </span>
            {filtered.length > limit && (
              <Button size="sm" variant="ghost" className="h-7" onClick={() => setLimit((l) => l + 20)}>
                Show more
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/* ================================================================ receipts archive */

function ReceiptsArchive({ data }: { data: WorkspaceData }) {
  const { open } = useActions()
  const [query, setQuery] = useState('')
  const settled = useMemo(() => {
    const settledAt = new Map<number, string>()
    for (const r of data.ledger ?? []) if (r.type !== 'FUND') settledAt.set(r.milestoneId, r.createdAt)
    return data.contracts
      .flatMap((c) => c.milestones.filter((m) => m.status === 'RELEASED' || m.status === 'REFUNDED').map((m) => ({ c, m, at: settledAt.get(m.id) ?? null })))
      .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
  }, [data])
  const q = query.trim().toLowerCase()
  const shown = settled.filter(({ c, m }) => !q || [m.title, c.title, c.clientName, c.freelancerName].some((s) => s.toLowerCase().includes(q)))

  return (
    <section aria-labelledby="receipts-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="receipts-title" className="text-lg font-medium">
            Escrow receipts archive
          </h2>
          <p className="text-sm text-muted-foreground">Bank-statement style certificates for every released or refunded milestone.</p>
        </div>
        {settled.length > 0 && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a receipt" aria-label="Find a receipt" className="h-9 rounded-full bg-card pl-9" />
          </div>
        )}
      </div>
      {settled.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">Receipts appear here once a milestone is released or refunded.</div>
      ) : shown.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No receipt matches “{query}”.</p>
      ) : (
        <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map(({ c, m, at }, i) => {
            const released = m.status === 'RELEASED'
            return (
              <motion.li key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="min-w-0">
                {/* The whole card opens the receipt; no competing solid buttons. */}
                <button
                  type="button"
                  onClick={() => open({ kind: 'receipt', contract: c, milestone: m })}
                  aria-label={`View receipt: ${m.title}, ${formatInr(m.amountPaise)}`}
                  className="group flex w-full min-w-0 flex-col rounded-2xl border bg-card p-5 text-left transition-colors outline-none hover:border-foreground/15 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 dark:hover:bg-white/[0.03]"
                >
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={cn('size-1.5 rounded-full', released ? 'bg-emerald-500' : 'bg-rose-400')} aria-hidden />
                    {released ? 'Released' : 'Refunded'}
                  </span>
                  <span className="mt-4 block text-[1.35rem] font-medium tracking-[-0.02em] tabular">{formatInr(m.amountPaise)}</span>
                  <span className="mt-1 line-clamp-2 w-full text-sm font-medium" title={c.title}>{m.title}</span>
                  <span className="block w-full truncate text-xs text-muted-foreground">
                    {data.contracts.length > 1 && `${c.title} · `}
                    {released ? `to ${c.freelancerName}` : `to ${c.clientName}`}
                  </span>
                  <span className="mt-4 flex w-full items-center justify-between border-t pt-3 text-xs">
                    <span className="text-muted-foreground">{at ? `Settled ${formatRelative(at)}` : 'Settled'}</span>
                    <span className="inline-flex items-center gap-1 font-medium text-foreground/80 transition-colors group-hover:text-foreground">
                      View receipt <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </span>
                </button>
              </motion.li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ page */

export default function PaymentsPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading, lastUpdated } = useWorkspace()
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
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-44 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    )
  }

  if (!holdsMoney) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Money hub" title="Payments & receipts" />
        <div className="rounded-2xl border bg-card p-10 text-center shadow-xs">
          <Scale className="mx-auto size-7 text-amber-600" aria-hidden />
          <p className="mt-3 text-lg font-medium">Arbitrators don’t hold money</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            Wallets, the ledger and receipts belong to the people whose money it is. You move money only by deciding a dispute, and every decision is recorded.
          </p>
          <Button asChild className="mt-5 h-9 rounded-full">
            <Link to="/disputes">Open the decision queue</Link>
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Money hub" title="Payments & receipts" aside={<span className="rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">Simulated · Indian rupees</span>} />
      {data && (
        <>
          <WalletSummaryCard user={user} data={data} />
          <History key={user.id} user={user} data={data} entries={entries} entriesError={entriesError} />
          <ReceiptsArchive data={data} />
        </>
      )}
    </div>
  )
}
