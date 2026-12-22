/*
 * V3 — "Mercury banking split". Editorial and calm: the balance sits unboxed on the canvas, contracts
 * and the ledger share one 8-column reading flow, and a sticky 4-column rail holds what needs you and
 * what the other side is doing. No counts beside headings; the header counts the rail's own items.
 */
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronRight } from 'lucide-react'
import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInrShort, type SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import type { AttentionItem } from '../attention'
import {
  accentFor,
  allocationParts,
  counterparty,
  ctaLabel,
  ErrorBanner,
  FirstRun,
  headlineFor,
  isFirstRun,
  MoveRow,
  OverviewHeader,
  PIP,
  pipsFor,
  progressText,
  contractBreakdown,
  ROW,
  RULE,
  SectionTitle,
  share,
  STROKE,
  SURFACE,
  titleFor,
  urgencyFor,
  useLiveContracts,
  useMoves,
  useOpenAction,
  useOverview,
  waitingOnOthers,
} from './overview-kit'

/* ================================================================ balance (unboxed) */

function BalanceHero({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const h = headlineFor(user, data)
  const parts = allocationParts(data)
  const total = parts.reduce((s, p) => s + p.value, 0)

  return (
    <section aria-label="Balances" className={cn('border-t pt-6', RULE)}>
      <p className="text-sm text-muted-foreground">{h.label}</p>
      <p className="mt-2 text-4xl font-semibold tracking-tight tabular sm:text-5xl">{formatInrShort(h.paise)}</p>
      <ul className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground">
        {h.metrics.map((m, i) => (
          <li key={m.label} className="flex items-baseline gap-2">
            {i > 0 && (
              <span className="text-muted-foreground/50" aria-hidden>
                ·
              </span>
            )}
            <span>
              <span className="font-medium text-foreground tabular">{m.value}</span> {m.label}
            </span>
          </li>
        ))}
      </ul>

      {total > 0 && (
        <div className="mt-6">
          <div className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-muted dark:bg-white/[0.05]" role="img" aria-label={parts.map((p) => `${p.label} ${share(p.value, total)}`).join(', ')}>
            {parts.map((p) => (p.value ? <span key={p.key} className={cn('h-full', p.bar)} style={{ width: `${(p.value / total) * 100}%` }} /> : null))}
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground" aria-hidden>
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5">
                <span className={cn('h-1.5 w-3 rounded-full', p.bar)} />
                {p.label}
                <span className="font-medium text-foreground tabular">{formatInrShort(p.value)}</span>
                <span className="tabular">{share(p.value, total)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/* ================================================================ active contracts */

const PIP_LEGEND = (['released', 'locked', 'disputed', 'pending'] as const).map((k) => ({ key: k, ...PIP[k] }))

function Pips({ contract }: { contract: Parameters<typeof pipsFor>[0] }) {
  const pips = pipsFor(contract)
  if (!pips.length) return <span className="text-xs text-muted-foreground">No milestones</span>
  return (
    <span className="flex items-center gap-1" role="img" aria-label={pips.map((p, i) => `Milestone ${i + 1} ${PIP[p.state].label.toLowerCase()}`).join(', ')}>
      {pips.map((p) => (
        <span key={p.id} className={cn('h-1.5 w-6 rounded-full', PIP[p.state].bar)} title={`${p.title} · ${PIP[p.state].label} · ${formatInrShort(p.amount)}`} />
      ))}
    </span>
  )
}

function ContractsSection({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const navigate = useNavigate()
  const live = useLiveContracts(data)

  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="v3-contracts">
      <SectionTitle id="v3-contracts" title="Active contracts" link={data.contracts.length ? { to: '/contracts', label: 'All contracts' } : undefined} className="px-5 pt-5 pb-3" />
      {live.length === 0 ? (
        <p className={cn('border-t px-5 py-5 text-sm text-muted-foreground', RULE)}>No active contracts. Finished work stays in Contracts.</p>
      ) : (
        <ul className={cn('divide-y border-t', RULE, 'dark:divide-white/[0.07]')}>
          {live.slice(0, 6).map((c) => {
            const b = contractBreakdown(c)
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } })}
                  className={cn(ROW, 'group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 px-5 py-4 text-left sm:grid-cols-[minmax(0,1fr)_auto_7.5rem]')}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {counterparty(c, user.role)} · <span className="tabular">{progressText(c)}</span>
                    </span>
                  </span>
                  <span className="order-last col-span-2 sm:order-none sm:col-span-1">
                    <Pips contract={c} />
                  </span>
                  <span className="flex items-center justify-end gap-2">
                    <span className="text-sm font-medium tabular">{formatInrShort(b.total)}</span>
                    <ChevronRight className="size-4 text-muted-foreground opacity-0 transition-opacity duration-150 ease-out group-hover:opacity-100 group-focus-visible:opacity-100" strokeWidth={STROKE} aria-hidden />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {live.length > 0 && (
        <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 border-t px-5 py-3 text-xs text-muted-foreground', RULE)} aria-label="Milestone colours">
          {PIP_LEGEND.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5">
              <span className={cn('h-1.5 w-3 rounded-full', p.bar)} aria-hidden />
              {p.label}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ recent ledger (unboxed hairline rows) */

function LedgerSection({ data, version }: { data: WorkspaceData; version: Date | null }) {
  const m = useMoves(data, version, 5)
  return (
    <section className="min-w-0" aria-labelledby="v3-ledger">
      <SectionTitle id="v3-ledger" title={m.title} link={m.rows.length ? m.link : undefined} className="pb-3" />
      {m.loading ? (
        <div className={cn('space-y-3 border-t pt-4', RULE)} aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : m.rows.length === 0 ? (
        <p className={cn('border-t py-4 text-sm text-muted-foreground', RULE)}>{m.empty}</p>
      ) : (
        <ul className={cn('border-t', RULE)}>
          {m.rows.map((r) => (
            <MoveRow key={r.key} r={r} className={cn('border-b py-3', RULE)} />
          ))}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ rail */

function ActionCard({ it, user }: { it: AttentionItem; user: SessionUser }) {
  const open = useOpenAction()
  const accent = accentFor(it)
  return (
    <li className={cn(SURFACE, 'relative overflow-hidden')}>
      <span className={cn('absolute inset-y-0 left-0 w-0.5', accent.bar)} aria-hidden />
      <div className="px-4 pt-3.5 pb-3">
        <p className="text-sm font-medium">{titleFor(it)}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{it.contract.title}</p>
        <p className={cn('mt-2.5 text-xs tabular', it.tone === 'warning' ? accent.text : 'text-muted-foreground')}>{urgencyFor(it)}</p>
      </div>
      <button
        type="button"
        onClick={() => open(it)}
        className={cn(ROW, 'group flex w-full items-center justify-between gap-2 border-t px-4 py-2.5 text-left text-sm font-medium tabular', RULE)}
      >
        {ctaLabel(it, user.role)}
        <ArrowRight className="size-3.5 text-muted-foreground transition-[translate] duration-150 ease-out group-hover:translate-x-0.5" strokeWidth={STROKE} aria-hidden />
      </button>
    </li>
  )
}

const RAIL_ACTIONS = 6

function Rail({ user, data, items }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[] }) {
  const navigate = useNavigate()
  const waiting = waitingOnOthers(user, data)
  const shown = items.slice(0, RAIL_ACTIONS)
  const more = items.length - shown.length

  return (
    <aside className="space-y-8 lg:sticky lg:top-20" aria-label="Your queue">
      <section aria-labelledby="v3-needs">
        <SectionTitle id="v3-needs" title="Needs your action" className="pb-3" />
        {items.length === 0 ? (
          <div className={cn(SURFACE, 'flex items-start gap-2.5 px-4 py-3.5 text-sm')} role="status">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400" strokeWidth={2} aria-hidden />
            <span>
              <span className="block font-medium">All caught up</span>
              <span className="text-muted-foreground">No pending approvals or disputes.</span>
            </span>
          </div>
        ) : (
          <ul className="space-y-3">
            {shown.map((it) => (
              <ActionCard key={it.key} it={it} user={user} />
            ))}
          </ul>
        )}
        {more > 0 && (
          <button type="button" onClick={() => navigate(user.role === 'ARBITRATOR' ? '/disputes' : '/contracts')} className="mt-3 text-xs text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground">
            And {more} more in {user.role === 'ARBITRATOR' ? 'Disputes' : 'Contracts'}
          </button>
        )}
      </section>

      {waiting.length > 0 && (
        <section aria-labelledby="v3-waiting">
          <SectionTitle id="v3-waiting" title="Waiting on others" className="pb-3" />
          <ul className={cn('border-t', RULE)}>
            {waiting.map((w) => (
              <li key={w.key} className={cn('border-b', RULE)}>
                <button type="button" onClick={() => navigate('/contracts', { state: { contractId: w.contractId, at: Date.now() } })} className={cn(ROW, 'block w-full py-3 text-left')}>
                  <span className="block text-sm">{w.text}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground tabular">{w.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}

/* ================================================================ page */

function V3Skeleton() {
  return (
    <div aria-busy>
      <div className="mb-8 space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-8 lg:col-span-8">
          <Skeleton className="h-44 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
        <div className="space-y-3 lg:col-span-4">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      </div>
    </div>
  )
}

export default function OverviewV3() {
  const { user, data, loading, error, lastUpdated, refresh, items } = useOverview()

  if (loading && !data) return <V3Skeleton />

  return (
    <div>
      <OverviewHeader user={user} data={data} actionCount={items.length} />
      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}

      {data &&
        (isFirstRun(user, data) ? (
          <FirstRun user={user} data={data} />
        ) : (
          // Columns stretch to the row so the rail's wrapper is as tall as the reading column and the rail can stick.
          <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-12">
            <div className="min-w-0 space-y-8 lg:col-span-8">
              <BalanceHero user={user} data={data} />
              <ContractsSection user={user} data={data} />
              <LedgerSection data={data} version={lastUpdated} />
            </div>
            <div className="min-w-0 lg:col-span-4">
              <Rail user={user} data={data} items={items} />
            </div>
          </div>
        ))}
    </div>
  )
}
