/*
 * Audit trail: polled every 3 s and patched in place, so reading and text selection are not disturbed.
 */
import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { api, isApiError, nameBook, statusLabel, type AuditViewRow } from '@/lib/api'
import { auditActionLabel, STATUS_TONE, TONE_CLASS } from '@/lib/domain'
import { RULE, STROKE, SURFACE } from '../overview/parts'
import { stampLine } from '../payments/model'
import { PRESS } from '../workspace/press'

function auditItem(row: AuditViewRow): string {
  if (row.entityType === 'MILESTONE') return nameBook.milestone(row.entityId) || 'A milestone'
  if (row.entityType === 'CONTRACT') return nameBook.contract(row.entityId) || 'A contract'
  if (row.entityType === 'DISPUTE') return 'A dispute'
  return 'An item'
}

function State({ status }: { status: string }) {
  return <span className={cn('inline-block rounded-full px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap ring-1 ring-inset', TONE_CLASS[STATUS_TONE[status] ?? 'neutral'])}>{statusLabel(status)}</span>
}

/** One grid for every row, so people, events and statuses line up down the page. */
const GRID = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 px-5 lg:grid-cols-[11rem_9rem_minmax(0,1fr)_16rem] lg:items-center'

// `names` is only a change signal: nameBook fills when the workspace loads, after the first poll may have rendered.
const Row = memo(function Row({ row, fresh }: { row: AuditViewRow; fresh: boolean; names: object | null }) {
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
      <span className="order-1 truncate font-medium lg:order-none">{nameBook.user(row.actorId, 'Platform (auto)')}</span>
      <span className="order-3 col-span-2 min-w-0 text-pretty lg:order-none lg:col-span-1">
        {auditActionLabel(row.action)} <span className="text-muted-foreground">· {auditItem(row)}</span>
      </span>
      {(row.fromStatus || row.toStatus) && (
        <span className="order-4 col-span-2 flex flex-wrap items-center gap-1.5 lg:order-none lg:col-span-1">
          {row.fromStatus && <State status={row.fromStatus} />}
          {row.fromStatus && row.toStatus && <ArrowRight className="size-3 text-muted-foreground" strokeWidth={STROKE} aria-label="to" />}
          {row.toStatus && <State status={row.toStatus} />}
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
}

/** Lives at page level so the trail keeps up to date whichever tab is showing. */
export function useAuditFeed(enabled: boolean): AuditFeed {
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

const PAGE = 50

export function AuditTrail({ feed: { rows, freshIds, error }, names }: { feed: AuditFeed; names: object | null }) {
  const [limit, setLimit] = useState(PAGE)
  return (
    <section className={cn(SURFACE, 'min-w-0 overflow-hidden')} aria-labelledby="audit-title">
      <div className="px-5 py-4">
        <h2 id="audit-title" className="text-sm font-medium">
          Audit trail
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Who changed what, and from which state to which. Updates by itself.</p>
      </div>
      {error && <p className="px-5 pb-3 text-sm text-destructive">{error}</p>}
      {!rows ? (
        <div className="space-y-2 px-5 pb-5">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className={cn('border-t px-5 py-12 text-center text-sm text-muted-foreground', RULE)}>Nothing recorded yet.</p>
      ) : (
        <>
          <div className={cn(GRID, 'hidden border-t py-2.5 text-xs font-medium text-muted-foreground lg:grid', RULE)} aria-hidden>
            <span>Date</span>
            <span>Who</span>
            <span>What happened</span>
            <span>Status change</span>
          </div>
          <ol aria-live="polite" aria-relevant="additions">
            {rows.slice(0, limit).map((r) => (
              <Row key={r.id} row={r} fresh={freshIds.has(r.id)} names={names} />
            ))}
          </ol>
          <div className={cn('flex min-h-11 items-center justify-between gap-3 border-t px-5 py-1.5 text-xs text-muted-foreground tabular', RULE)}>
            <span role="status">
              Showing {Math.min(limit, rows.length)} of {rows.length} events
            </span>
            {rows.length > limit && (
              <Button size="sm" variant="ghost" className={cn(PRESS, '-mr-2.5')} onClick={() => setLimit((l) => l + PAGE)}>
                Show more
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  )
}
