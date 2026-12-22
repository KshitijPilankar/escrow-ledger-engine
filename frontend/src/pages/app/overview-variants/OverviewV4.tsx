/*
 * V4 — "Executive command". Structured and high-contrast: a portfolio card whose centrepiece is one
 * stacked bar per contract, a priority card that leads with the single most urgent action, and an
 * equal-height pair of contracts and ledger cards underneath. Rows in each pair stretch to one height.
 */
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, ChevronRight } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatInrShort, type ContractDetail, type SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import type { AttentionItem } from '../attention'
import { CTA } from '../shell-kit'
import {
  accentFor,
  contractBreakdown,
  counterparty,
  ErrorBanner,
  FirstRun,
  headlineFor,
  isFirstRun,
  MoveRow,
  nextStep,
  OverviewHeader,
  PIP,
  pipsFor,
  plural,
  progressText,
  ROW,
  RULE,
  SectionTitle,
  shortCta,
  STROKE,
  urgencyFor,
  useLiveContracts,
  useMoves,
  useOpenAction,
  useOverview,
  waitingOnOthers,
} from './overview-kit'

/** The card treatment the brief asks for: hairline, rounded-2xl, #101015 on obsidian. */
const CARD = 'rounded-2xl border bg-card dark:border-white/[0.08] dark:bg-[#101015]'

/* ================================================================ portfolio */

const LEGEND = (['released', 'locked', 'disputed', 'pending'] as const).map((k) => ({ key: k, ...PIP[k] }))

function ContractBar({ c, role }: { c: ContractDetail; role: SessionUser['role'] }) {
  const navigate = useNavigate()
  const b = contractBreakdown(c)
  const summary = b.parts.map((p) => `${PIP[p.state].label} ${formatInrShort(p.value)}`).join(', ')
  return (
    <li>
      <div className="flex items-baseline justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } })}
          className="group min-w-0 rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          aria-label={`${c.title}: ${summary}`}
        >
          <span className="block truncate text-sm font-medium transition-colors duration-150 ease-out group-hover:text-indigo-600 dark:group-hover:text-indigo-400">{c.title}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {counterparty(c, role)} · <span className="tabular">{progressText(c)}</span>
          </span>
        </button>
        <span className="shrink-0 text-sm font-medium tabular">{formatInrShort(b.total)}</span>
      </div>
      <div className="mt-2.5 flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted dark:bg-white/[0.05]" aria-hidden>
        {b.parts.map((p) => (
          <Tooltip key={p.state}>
            <TooltipTrigger asChild>
              <span className={cn('h-full min-w-1 cursor-default transition-opacity duration-150 ease-out hover:opacity-80', PIP[p.state].bar)} style={{ width: `${(p.value / b.total) * 100}%` }} />
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={6} className="tabular">
              {PIP[p.state].label} · {formatInrShort(p.value)} · {plural(p.count, 'milestone')}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </li>
  )
}

function PortfolioCard({ user, data }: { user: SessionUser; data: WorkspaceData }) {
  const h = headlineFor(user, data)
  const live = useLiveContracts(data).filter((c) => pipsFor(c).length > 0)
  // The two money figures beside the headline; the contract count is already in the header line.
  const side = h.metrics.slice(0, 2)

  return (
    <section className={cn(CARD, 'flex h-full min-w-0 flex-col p-6')} aria-label="Escrow portfolio">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{h.label}</p>
          <p className="mt-1.5 text-4xl font-semibold tracking-tight tabular">{formatInrShort(h.paise)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-10">
          {side.map((m) => (
            <div key={m.label} className="min-w-0">
              <dt className="text-sm text-muted-foreground first-letter:uppercase">{m.label}</dt>
              <dd className="mt-1.5 text-xl font-semibold tracking-tight tabular">{m.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={cn('mt-6 flex flex-1 flex-col border-t pt-5', RULE)}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
          <h2 className="text-sm font-medium">By contract</h2>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Bar colours">
            {LEGEND.map((l) => (
              <li key={l.key} className="flex items-center gap-1.5">
                <span className={cn('h-1.5 w-3 rounded-full', l.bar)} aria-hidden />
                {l.label}
              </li>
            ))}
          </ul>
        </div>
        {live.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No active contracts with milestones yet.</p>
        ) : (
          <ul className="mt-5 flex flex-1 flex-col justify-around gap-6">
            {live.slice(0, 5).map((c) => (
              <ContractBar key={c.id} c={c} role={user.role} />
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/* ================================================================ priority */

function PriorityCard({ user, data, items }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[] }) {
  const open = useOpenAction()
  const navigate = useNavigate()
  const [top, ...rest] = items
  const waiting = waitingOnOthers(user, data, 3)

  return (
    <section className={cn(CARD, 'flex h-full min-w-0 flex-col justify-between gap-6 p-6')} aria-labelledby="v4-priority">
      {top ? (
        <div>
          <h2 id="v4-priority" className="text-sm text-muted-foreground">
            Most urgent
          </h2>
          <p className="mt-3 text-xl font-semibold tracking-tight tabular">{top.verb}</p>
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{top.milestone ? `${top.milestone.title} · ${top.contract.title}` : top.contract.title}</p>
          <p className={cn('mt-3 flex items-center gap-2 text-sm tabular', top.tone === 'warning' && accentFor(top).text)}>
            <span className={cn('size-1.5 rounded-full', accentFor(top).bar)} aria-hidden />
            {urgencyFor(top)}
          </p>
          <Button className={cn(CTA, 'mt-5 transition-[background-color,scale] duration-150 ease-out active:scale-[0.98]')} onClick={() => open(top)}>
            {shortCta(top, user.role)} <ArrowRight aria-hidden />
          </Button>
        </div>
      ) : (
        <div role="status">
          <h2 id="v4-priority" className="text-sm text-muted-foreground">
            Needs your action
          </h2>
          <p className="mt-3 flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Check className="size-5 text-emerald-700 dark:text-emerald-400" strokeWidth={2} aria-hidden /> All caught up
          </p>
          <p className="mt-1 text-sm text-muted-foreground">No pending approvals or disputes.</p>
        </div>
      )}

      {rest.length > 0 ? (
        <div>
          <h3 className="text-xs font-medium text-muted-foreground">Also needs you</h3>
          <ul className={cn('mt-2 border-t', RULE)}>
            {rest.slice(0, 4).map((it) => (
              <li key={it.key} className={cn('border-b', RULE)}>
                <button type="button" onClick={() => open(it)} className={cn(ROW, 'group -mx-2 grid w-[calc(100%+1rem)] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-md px-2 py-2.5 text-left')}>
                  <span className={cn('size-1.5 rounded-full', accentFor(it).bar)} aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium tabular">{it.verb}</span>
                    <span className="block truncate text-xs text-muted-foreground">{urgencyFor(it)} · {it.contract.title}</span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground transition-[translate] duration-150 ease-out group-hover:translate-x-0.5" strokeWidth={STROKE} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          {rest.length > 4 && <p className="mt-2 text-xs text-muted-foreground">And {rest.length - 4} more in Contracts</p>}
        </div>
      ) : waiting.length > 0 ? (
        <div>
          <h3 className="text-xs font-medium text-muted-foreground">Waiting on others</h3>
          <ul className={cn('mt-2 border-t', RULE)}>
            {waiting.map((w) => (
              <li key={w.key} className={cn('border-b', RULE)}>
                <button type="button" onClick={() => navigate('/contracts', { state: { contractId: w.contractId, at: Date.now() } })} className={cn(ROW, '-mx-2 block w-[calc(100%+1rem)] rounded-md px-2 py-2.5 text-left')}>
                  <span className="block truncate text-sm">{w.text}</span>
                  <span className="block text-xs text-muted-foreground tabular">{w.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

/* ================================================================ bottom pair */

function ContractsCard({ user, data, rows }: { user: SessionUser; data: WorkspaceData; rows: number }) {
  const navigate = useNavigate()
  const live = useLiveContracts(data)
  return (
    <section className={cn(CARD, 'flex h-full min-w-0 flex-col overflow-hidden')} aria-labelledby="v4-contracts">
      <SectionTitle id="v4-contracts" title="Active contracts" link={data.contracts.length ? { to: '/contracts', label: 'All contracts' } : undefined} className="px-6 pt-5 pb-3" />
      {live.length === 0 ? (
        <p className={cn('border-t px-6 py-5 text-sm text-muted-foreground', RULE)}>No active contracts. Finished work stays in Contracts.</p>
      ) : (
        <ul className={cn('flex flex-1 flex-col divide-y border-t', RULE, 'dark:divide-white/[0.07]')}>
          {live.slice(0, rows).map((c) => {
            const pips = pipsFor(c)
            const next = nextStep(c, user.role)
            return (
              <li key={c.id} className="flex flex-1">
                <button
                  type="button"
                  onClick={() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } })}
                  className={cn(ROW, 'group grid w-full grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-5 gap-y-2.5 px-6 py-4 text-left')}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{c.title}</span>
                    <span className="block truncate text-xs text-muted-foreground">{counterparty(c, user.role)}</span>
                  </span>
                  <span className="text-right text-sm font-medium tabular">{formatInrShort(contractBreakdown(c).total)}</span>
                  <span className="col-span-2 flex items-center gap-3">
                    <span className="flex flex-1 gap-1" aria-hidden>
                      {pips.map((p) => (
                        <span key={p.id} className={cn('h-1.5 flex-1 rounded-full', PIP[p.state].bar)} title={`${p.title} · ${PIP[p.state].label}`} />
                      ))}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular">{progressText(c)}</span>
                  </span>
                  {next && (
                    <span className="col-span-2 truncate text-xs text-muted-foreground">
                      <span className="text-foreground/80">Next up</span> · {next}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function LedgerCard({ data, version, rows }: { data: WorkspaceData; version: Date | null; rows: number }) {
  const m = useMoves(data, version, rows)
  return (
    <section className={cn(CARD, 'flex h-full min-w-0 flex-col overflow-hidden')} aria-labelledby="v4-ledger">
      <SectionTitle id="v4-ledger" title={m.title} link={m.rows.length ? m.link : undefined} className="px-6 pt-5 pb-3" />
      {m.loading ? (
        <div className={cn('space-y-3 border-t px-6 py-4', RULE)} aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : m.rows.length === 0 ? (
        <p className={cn('border-t px-6 py-5 text-sm text-muted-foreground', RULE)}>{m.empty}</p>
      ) : (
        <ul className={cn('flex flex-1 flex-col divide-y border-t', RULE, 'dark:divide-white/[0.07]')}>
          {m.rows.map((r) => (
            <MoveRow key={r.key} r={r} className="flex-1 content-center px-6 py-3" />
          ))}
        </ul>
      )}
    </section>
  )
}

/* ================================================================ page */

function V4Skeleton() {
  return (
    <div aria-busy>
      <div className="mb-8 space-y-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-64" />
      </div>
      <div className="grid gap-5 lg:grid-cols-12">
        <Skeleton className="h-80 rounded-2xl lg:col-span-8" />
        <Skeleton className="h-80 rounded-2xl lg:col-span-4" />
        <Skeleton className="h-72 rounded-2xl lg:col-span-6" />
        <Skeleton className="h-72 rounded-2xl lg:col-span-6" />
      </div>
    </div>
  )
}

export default function OverviewV4() {
  const { user, data, loading, error, lastUpdated, refresh, items } = useOverview()

  const liveCount = data ? data.contracts.filter((c) => c.status === 'ACTIVE' || c.status === 'DRAFT').length : 0

  if (loading && !data) return <V4Skeleton />

  return (
    <div>
      <OverviewHeader user={user} data={data} actionCount={items.length} />
      {error && <ErrorBanner error={error} onRetry={() => void refresh()} />}

      {data &&
        (isFirstRun(user, data) ? (
          <FirstRun user={user} data={data} className="rounded-2xl" />
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-12 lg:items-stretch">
              <div className="min-w-0 lg:col-span-8">
                <PortfolioCard user={user} data={data} />
              </div>
              <div className="min-w-0 lg:col-span-4">
                <PriorityCard user={user} data={data} items={items} />
              </div>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-12 lg:items-stretch">
              <div className="min-w-0 lg:col-span-6">
                <ContractsCard user={user} data={data} rows={5} />
              </div>
              <div className="min-w-0 lg:col-span-6">
                {/* Two contracts against five ledger rows leaves the pair lopsided; four keeps the rows close in height. */}
                <LedgerCard data={data} version={lastUpdated} rows={liveCount <= 2 ? 4 : 5} />
              </div>
            </div>
          </div>
        ))}
    </div>
  )
}
