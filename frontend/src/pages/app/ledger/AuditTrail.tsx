/*
 * Audit trail: polled every 3 s and patched in place, so reading and text selection are not disturbed.
 * The activity chart, the table and the CSV all read the same filtered list.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Download, History, RefreshCw, Search, SearchX } from 'lucide-react'
import { cn } from 'cn'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, isApiError, nameBook, statusLabel, type AuditViewRow } from '@/lib/api'
import { auditActionLabel, STATUS_TONE, TONE_CLASS } from '@/lib/domain'
import { RULE, Segmented, STROKE, SURFACE } from '../overview/parts'
import { stampLine } from '../payments/model'
import { CTA, PRESS } from '../workspace/press'
import { ActivityPrism } from './ActivityPrism'
import { csvStamp, downloadCsv, unnumbered } from './model'

function auditItem(row: AuditViewRow): string {
  if (row.entityType === 'MILESTONE') return nameBook.milestone(row.entityId) || 'A milestone'
  if (row.entityType === 'CONTRACT') return nameBook.contract(row.entityId) || 'A contract'
  if (row.entityType === 'DISPUTE') return 'A dispute'
  if (row.entityType === 'PAYOUT') return 'A withdrawal'
  return 'An item'
}

const who = (row: AuditViewRow) => nameBook.person(row.actorId, 'Platform (auto)')

type Category = 'ALL' | 'MILESTONE' | 'CONTRACT' | 'DISPUTE'

const category = (row: AuditViewRow): string => (row.entityType === 'DISPUTE' || row.action.includes('DISPUTE') ? 'DISPUTE' : row.entityType)

function State({ status }: { status: string }) {
  return <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap ring-1 ring-inset', TONE_CLASS[STATUS_TONE[status] ?? 'neutral'])}>{statusLabel(status)}</span>
}

/** Creation events carry no transition; they show the status the new item starts in. */
const STARTS_AS: Record<string, string> = { CREATE_CONTRACT: 'DRAFT', ADD_MILESTONE: 'PENDING_FUNDING' }

/** One grid for every row, so people, events and statuses line up down the page. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-5 lg:grid-cols-[11rem_9rem_minmax(0,1fr)_16rem] lg:items-center'

// `names` is only a change signal: nameBook fills when the workspace loads, after the first poll may have rendered.
const Row = memo(function Row({ row, fresh }: { row: AuditViewRow; fresh: boolean; names: object | null }) {
  const to = row.toStatus || STARTS_AS[row.action]
  return (
    <motion.li
      initial={fresh ? { backgroundColor: 'rgba(59,91,230,0.10)' } : false}
      animate={{ backgroundColor: 'rgba(59,91,230,0)' }}
      transition={{ duration: 2 }}
      className={cn(GRID, 'border-t py-3.5 text-[13.5px]', RULE)}
    >
      <time dateTime={row.createdAt} className="order-2 text-right text-xs whitespace-nowrap text-muted-foreground tabular lg:order-none lg:text-left">
        {stampLine(row.createdAt)}
      </time>
      <span className="order-1 truncate font-medium lg:order-none">{who(row)}</span>
      <span className="order-3 col-span-2 min-w-0 text-pretty lg:order-none lg:col-span-1">
        <span className="font-medium">{auditActionLabel(row.action)}</span> <span className="text-muted-foreground">· {auditItem(row)}</span>
      </span>
      {(row.fromStatus || to) && (
        <span className="order-4 col-span-2 flex flex-wrap items-center gap-1.5 lg:order-none lg:col-span-1">
          {row.fromStatus && <span className="text-xs text-muted-foreground">{statusLabel(row.fromStatus)}</span>}
          {row.fromStatus && to && <ArrowRight className="size-3 text-muted-foreground" strokeWidth={STROKE} aria-label="to" />}
          {to && <State status={to} />}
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

export interface AuditFeed {
  rows: AuditViewRow[] | null
  freshIds: Set<number>
  error: string
  refresh: () => Promise<void>
}

// The last read, so coming back to the page shows the trail at once while it is read again.
let cache: { userId: number; rows: AuditViewRow[] } | null = null

/** Lives at page level so the trail keeps up to date whichever tab is showing. */
export function useAuditFeed(enabled: boolean, userId: number): AuditFeed {
  const [rows, setRows] = useState<AuditViewRow[] | null>(() => (cache?.userId === userId ? cache.rows : null))
  const [error, setError] = useState('')
  const seen = useRef<Set<number> | null>(rows && new Set(rows.map((r) => r.id)))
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
      cache = { userId, rows: sorted }
      setError('')
    } catch (err) {
      if (!(isApiError(err) && err.code === 'WRITES_LOCKED')) setError(err instanceof Error ? err.message : 'Could not load the audit trail.')
    }
  }, [userId])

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

  return { rows, freshIds, error, refresh: poll }
}

const PAGE = 50
const SEARCH =
  'h-9 w-full rounded-lg border border-slate-900/[0.1] bg-white pr-3 pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 dark:border-white/[0.1] dark:bg-[#101015]'
const OUTLINE = 'h-9 rounded-lg bg-white px-2.5 dark:bg-[#101015]'

export function AuditTrail({ feed: { rows, freshIds, error }, names, busy, onRefresh }: { feed: AuditFeed; names: object | null; busy: boolean; onRefresh: () => void }) {
  const [limit, setLimit] = useState(PAGE)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<Category>('ALL')
  const q = query.trim().toLowerCase()
  // `names` is a dependency because the search reads names that arrive with the workspace.
  const filtered = useMemo(
    () =>
      rows &&
      rows.filter(
        (r) =>
          (picked === 'ALL' || category(r) === picked) &&
          (!q || [who(r), auditActionLabel(r.action), auditItem(r), statusLabel(r.fromStatus), statusLabel(r.toStatus)].some((t) => t.toLowerCase().includes(q))),
      ),
    [rows, picked, q, names],
  )
  const narrowed = q !== '' || picked !== 'ALL'
  const total = rows?.length ?? 0
  const count = filtered?.length ?? 0
  const shown = Math.min(limit, count)
  const noun = (n: number) => (n === 1 ? 'event' : 'events')

  const reset = () => {
    setQuery('')
    setPicked('ALL')
    setLimit(PAGE)
  }
  const exportCsv = () =>
    downloadCsv(
      'audit-trail',
      ['Date', 'Who', 'Action', 'Item', 'From', 'To'],
      (filtered ?? []).map((r) => [csvStamp(r.createdAt), who(r), auditActionLabel(r.action), unnumbered(auditItem(r)), statusLabel(r.fromStatus), statusLabel(r.toStatus)]),
      `${count} ${noun(count)}`,
    )

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative min-w-0 flex-1 sm:min-w-44 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
          <input
            type="search"
            name="audit-search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setLimit(PAGE)
            }}
            placeholder="Person, action or item"
            aria-label="Search audit events"
            className={SEARCH}
          />
        </div>
        <div className="order-last w-full sm:order-none sm:w-auto [&>div]:w-full">
          <Segmented
            label="Filter by category"
            options={[
              { id: 'ALL', label: 'All' },
              { id: 'MILESTONE', label: 'Milestones' },
              { id: 'CONTRACT', label: 'Contracts' },
              { id: 'DISPUTE', label: 'Disputes' },
            ]}
            value={picked}
            onChange={(next: Category) => {
              setPicked(next)
              setLimit(PAGE)
            }}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" className={cn(PRESS, OUTLINE)} disabled={busy} onClick={onRefresh} aria-label="Refresh audit trail">
            <RefreshCw strokeWidth={STROKE} className={cn(busy && 'animate-spin')} aria-hidden /> <span className="hidden md:inline">Refresh</span>
          </Button>
          <Button variant="outline" className={cn(PRESS, OUTLINE)} disabled={count === 0} onClick={exportCsv} aria-label="Export CSV">
            <Download strokeWidth={STROKE} aria-hidden /> <span className="hidden md:inline">Export CSV</span>
          </Button>
        </div>
      </div>

      <ActivityPrism rows={filtered} />

      <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="audit-title">
        <h2 id="audit-title" className="px-5 py-3.5 text-sm font-medium">
          Audit trail
        </h2>
        {error && <p className="px-5 pb-3 text-sm text-destructive">{error}</p>}
        {!filtered ? (
          <div className="space-y-2 px-5 pb-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-8" />
            ))}
          </div>
        ) : total === 0 ? (
          <EmptyState
            className={cn('border-t', RULE)}
            icon={History}
            title="Nothing recorded yet"
            line="Every contract, milestone and dispute step appears here."
            action={
              <Button className={cn(CTA, PRESS)} disabled={busy} onClick={onRefresh}>
                Refresh
              </Button>
            }
          />
        ) : (
          <>
            {count === 0 ? (
              <EmptyState
                className={cn('border-t', RULE)}
                icon={SearchX}
                title="No event matches"
                line="Nothing fits this search and category."
                action={
                  <Button className={cn(CTA, PRESS)} onClick={reset}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <>
                <div className={cn(GRID, 'hidden border-t py-2.5 text-xs font-medium text-muted-foreground lg:grid', RULE)} aria-hidden>
                  <span>Date</span>
                  <span>Who</span>
                  <span>What happened</span>
                  <span>Status change</span>
                </div>
                <ol aria-live="polite" aria-relevant="additions" className={cn('transition-opacity duration-150', busy && 'opacity-60')}>
                  {filtered.slice(0, limit).map((r) => (
                    <Row key={r.id} row={r} fresh={freshIds.has(r.id)} names={names} />
                  ))}
                </ol>
              </>
            )}
            <div className={cn('flex min-h-11 items-center justify-between gap-3 border-t px-5 py-1.5 text-xs text-muted-foreground tabular', RULE)}>
              <span role="status">{narrowed || shown < total ? `Showing ${shown} of ${total} ${noun(total)}` : `${total} ${noun(total)}`}</span>
              <div className="-mr-2.5 flex items-center gap-1">
                {narrowed && (
                  <Button size="sm" variant="ghost" className={PRESS} onClick={reset}>
                    Reset filters
                  </Button>
                )}
                {count > limit && (
                  <Button size="sm" variant="ghost" className={PRESS} onClick={() => setLimit((l) => l + PAGE)}>
                    Show more
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
