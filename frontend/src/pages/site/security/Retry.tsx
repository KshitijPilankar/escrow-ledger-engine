import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from 'cn'
import { BUTTON, FOCUS } from '../how-it-works/kit'
import { Card, Count, PRIMARY, QUIET } from './kit'

/** Time between the steps of the walk-through, and before a step that first had to approve. */
const SPACING = 1400
const CATCH_UP = 600
/** The log keeps its height for this many rows, so a new row never moves the page. */
const ROWS = 4

type Kind = 'approve' | 'retry' | 'change'

const STEPS: readonly { kind: Kind; title: string; body: string }[] = [
  { kind: 'approve', title: 'Approve ₹25,000', body: 'You approve the milestone. Payment goes through, then your Wi-Fi drops.' },
  { kind: 'retry', title: 'Retry on bad Wi-Fi', body: 'Your app sends the same approval again. You get the original receipt—₹0 extra.' },
  { kind: 'change', title: 'Try changing to ₹40,000', body: 'If a retry tries to sneak in a different amount, Escrow blocks it.' },
]

/**
 * What the engine does with an approval it has not seen, has seen, and has seen with a different amount
 * (IdempotentExecutor). Only the first one moves money.
 */
const ROW: Record<Kind, { title: string; note: string; result: string; tone: string }> = {
  approve: { title: 'Approved ₹25,000', note: 'Paid once · Wi-Fi dropped', result: '₹25,000', tone: 'text-emerald-400' },
  retry: { title: 'Same approval retried', note: 'Original receipt returned', result: '₹0 extra', tone: 'text-zinc-400' },
  change: { title: 'Changed amount (₹40,000)', note: "Blocked · doesn't match original", result: 'Blocked', tone: 'text-amber-400' },
}

/** A quiet hairline button for the actions inside the card. */
const LINE = cn(BUTTON, 'h-10 border border-white/[0.1] px-2 text-[13px] text-zinc-200 sm:px-4 sm:text-sm hover:border-white/[0.16] hover:bg-white/[0.04] hover:text-white')

/** One approval, then any number of retries and changed amounts. Nothing plays until the visitor asks. */
export function Retry({ active }: { active: boolean }) {
  const [log, setLog] = useState<readonly Kind[]>([])
  const [walking, setWalking] = useState(false)
  const timers = useRef<number[]>([])
  const paid = log.length > 0
  const last = log.at(-1)

  const stop = () => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
    setWalking(false)
  }
  const later = (ms: number, run: () => void) => timers.current.push(window.setTimeout(run, ms))

  // Leaving the tab ends a walk-through, so it never finishes out of sight.
  useEffect(() => {
    if (!active) stop()
  }, [active])
  useEffect(() => stop, [])

  /** Adds one request. A retry or a change first needs an approval, so that comes first, a moment earlier. */
  function act(kind: Kind) {
    stop()
    if (kind === 'approve') {
      if (!paid) setLog(['approve'])
      return
    }
    if (paid) return setLog((l) => [...l, kind])
    setLog(['approve'])
    later(CATCH_UP, () => setLog((l) => [...l, kind]))
  }

  function walk() {
    stop()
    setWalking(true)
    setLog(['approve'])
    later(SPACING, () => setLog((l) => [...l, 'retry']))
    later(2 * SPACING, () => {
      setLog((l) => [...l, 'change'])
      setWalking(false)
    })
  }

  function reset() {
    stop()
    setLog([])
  }

  const step = last ? STEPS.findIndex((s) => s.kind === last) : -1
  const shown = log.map((kind, i) => ({ kind, n: i + 1 })).slice(-ROWS)

  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-12 lg:grid-rows-[1fr_auto] lg:gap-y-6">
      <div className="flex flex-col lg:col-span-5">
        <ol className="border-t border-white/[0.07]">
          {STEPS.map((s, i) => {
            const on = i === step
            return (
              <li key={s.kind} className="relative border-b border-white/[0.07]">
                <span aria-hidden className={cn('absolute inset-y-0 left-0 w-0.5 origin-top bg-indigo-400 transition-[scale] duration-200 ease-out', on ? 'scale-y-100' : 'scale-y-0')} />
                <button
                  type="button"
                  aria-current={on ? 'step' : undefined}
                  onClick={() => act(s.kind)}
                  className={cn('grid w-full grid-cols-[1.75rem_minmax(0,1fr)] py-4 pr-4 pl-3 text-left transition-colors duration-150 hover:bg-white/[0.02]', FOCUS)}
                >
                  <span className="text-[15px] leading-6 text-zinc-400 tabular-nums">{i + 1}</span>
                  <span>
                    <span className={cn('block text-[15px] leading-6 font-medium transition-colors duration-150', on ? 'text-white' : 'text-zinc-200')}>{s.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-pretty text-zinc-400">{s.body}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" onClick={walk} disabled={walking} className={cn(PRIMARY, 'disabled:opacity-60')}>
            Walk through all 3
          </button>
          <button type="button" onClick={reset} disabled={!paid} className={QUIET}>
            Reset
          </button>
        </div>
      </div>

      <Card className="flex flex-col lg:col-span-7" data-retry={log.length}>
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-white">Brand Identity</p>
            <p className="mt-0.5 text-sm text-zinc-400 tabular-nums">Milestone ₹25,000</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-zinc-400">Total paid</p>
            <p data-total className={cn('mt-0.5 text-xl leading-7 font-semibold tracking-tight tabular-nums transition-colors duration-200 sm:text-2xl sm:leading-8', paid ? 'text-emerald-400' : 'text-white')}>
              {paid ? '₹25,000' : '₹0'}
            </p>
          </div>
        </div>

        {/* One row of 40px buttons in both states, on phones too, so approving never moves the card. */}
        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:flex">
          {paid ? (
            <>
              <button type="button" onClick={() => act('retry')} className={LINE}>
                Retry same approval
              </button>
              <button type="button" onClick={() => act('change')} className={LINE}>
                Try ₹40,000 instead
              </button>
            </>
          ) : (
            <button type="button" onClick={() => act('approve')} className={cn(PRIMARY, 'col-span-2 h-10 px-4 sm:col-auto')}>
              Approve ₹25,000
            </button>
          )}
        </div>

        {/* Room for four rows from the start. A row is one line on wide screens and two on phones. */}
        <ol aria-label="Activity" className="relative mt-5 min-h-[17rem] flex-1 border-t border-white/[0.07] sm:min-h-[14.5rem]">
          {!paid && <li className="py-4 text-sm leading-relaxed text-pretty text-zinc-400">Click Approve ₹25,000 to see what happens when Wi-Fi drops mid-payment.</li>}
          <AnimatePresence initial={false}>
            {shown.map(({ kind, n }) => {
              const r = ROW[kind]
              return (
                <motion.li
                  key={n}
                  layout="position"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  data-row={kind}
                  className="flex items-center justify-between gap-4 border-b border-white/[0.07] py-3"
                >
                  <div className="min-w-0 sm:flex sm:items-baseline sm:gap-3">
                    <p className="truncate text-sm font-medium text-white tabular-nums">
                      #{n} · {r.title}
                    </p>
                    <p className="truncate text-sm text-zinc-400">{r.note}</p>
                  </div>
                  <p className={cn('shrink-0 text-sm font-medium tabular-nums', r.tone)}>{r.result}</p>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>

        <dl className="relative mt-4 grid grid-cols-2 gap-4 border-t border-white/[0.07] pt-4">
          <Count label="Requests sent">{log.length}</Count>
          <div className="text-right">
            <Count label="Extra charged">₹0</Count>
          </div>
        </dl>
        <p role="status" className="sr-only">
          {last && `Request ${log.length}: ${ROW[last].title}. ${ROW[last].note}. Total paid ₹25,000, extra charged ₹0.`}
        </p>
      </Card>

      <p className="text-xs leading-relaxed text-pretty text-zinc-400 lg:col-span-12">
        An example. Every approval carries a unique receipt tag behind the scenes so retries never double-charge.
      </p>
    </div>
  )
}
