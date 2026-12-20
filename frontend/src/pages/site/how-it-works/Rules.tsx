import { useEffect, useRef, type ReactNode } from 'react'
import { animate, motion, useInView, useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { EASE_OUT } from '../site-config'
import { Section } from './kit'

const DRAW = { duration: 0.6, ease: EASE_OUT }
const VIEW = { once: true, amount: 0.15 } as const

/** Three quarters of a clock face, drawn once. */
function Arc() {
  const reduce = useReducedMotion()
  return (
    <svg viewBox="0 0 24 24" className="size-6 -rotate-90" fill="none" strokeWidth={2} aria-hidden>
      <circle cx={12} cy={12} r={10} stroke="#fff" strokeOpacity={0.12} />
      <motion.circle
        cx={12}
        cy={12}
        r={10}
        stroke="#818CF8"
        strokeLinecap="round"
        initial={{ pathLength: reduce ? 0.75 : 0 }}
        whileInView={{ pathLength: 0.75 }}
        viewport={VIEW}
        transition={reduce ? { duration: 0 } : DRAW}
      />
    </svg>
  )
}

/** Two rounds, and no third. */
function Pips() {
  return (
    <span className="flex h-6 items-center gap-1.5" aria-hidden>
      {[true, true, false].map((on, i) => (
        <span key={i} className={cn('size-2 rounded-full', on ? 'bg-indigo-400' : 'border border-white/25')} />
      ))}
    </span>
  )
}

/** Clipped by a parent that never moves, so it is in view (and draws) even while the fill is at zero. */
function Grace() {
  return (
    <motion.span className="flex h-6 items-center" initial="empty" whileInView="full" viewport={VIEW} aria-hidden>
      <span className="h-1 w-10 overflow-hidden rounded-full bg-white/[0.12]">
        <motion.span className="block h-full origin-left rounded-full bg-indigo-400" variants={{ empty: { scaleX: 0 }, full: { scaleX: 2 / 3 } }} transition={DRAW} />
      </span>
    </motion.span>
  )
}

interface Rule {
  from?: number
  to: number
  before?: string
  after?: string
  title: string
  body: string
  mark: ReactNode
}

const RULES: readonly Rule[] = [
  { to: 72, after: ' h', title: 'Review window', body: 'Starts when work is delivered. Silence releases the payment.', mark: <Arc /> },
  { to: 2, title: 'Change requests', body: 'Per milestone. After that, approve or raise a dispute.', mark: <Pips /> },
  { to: 48, after: ' h', title: 'Reclaim grace', body: 'After the due date, if nothing was delivered.', mark: <Grace /> },
  {
    // Counts down: the fee falls to nothing.
    from: 10,
    to: 0,
    before: '₹',
    title: 'Commission',
    body: 'The freelancer receives 100% of every milestone.',
    mark: <span className="flex h-6 items-center rounded-md border border-emerald-400/25 bg-emerald-400/[0.08] px-2 text-xs font-medium whitespace-nowrap text-emerald-300">100% payout</span>,
  },
]

/** Runs once when it comes into view. Screen readers and reduced motion get the final figure straight away. */
function Ticker({ from = 0, to }: { from?: number; to: number }) {
  const el = useRef<HTMLSpanElement>(null)
  const seen = useInView(el, VIEW)
  const reduce = useReducedMotion()
  useEffect(() => {
    const node = el.current
    if (!node) return
    if (reduce || !seen) {
      node.textContent = String(reduce ? to : from)
      return
    }
    const run = animate(from, to, {
      duration: 0.6,
      ease: 'easeOut',
      onUpdate: (v) => {
        node.textContent = String(Math.round(v))
      },
    })
    return () => run.stop()
  }, [seen, reduce, from, to])
  return (
    <>
      <span ref={el} aria-hidden>
        {to}
      </span>
      <span className="sr-only">{to}</span>
    </>
  )
}

export function Rules() {
  return (
    <Section>
      {/* The 1px gaps are the hairlines, so they stay right in one, two or four columns. */}
      <ul data-stats className="grid grid-cols-[minmax(0,1fr)] gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1C1C21] sm:grid-cols-2 lg:grid-cols-4">
        {RULES.map(({ from, to, before, after, title, body, mark }) => (
          <li key={title} onPointerMove={trackPointer} className="group/spot relative bg-[#101015] p-5 sm:p-6 lg:p-7">
            <Spotlight />
            <div className="relative">
              <div className="flex items-start justify-between gap-3">
                <p className="text-3xl leading-none font-semibold tracking-tight whitespace-nowrap text-white tabular-nums lg:text-4xl">
                  {before}
                  <Ticker from={from} to={to} />
                  {after}
                </p>
                {mark}
              </div>
              <p className="mt-5 text-[15px] font-medium text-white">{title}</p>
              <p className="mt-1 text-sm leading-relaxed text-pretty text-zinc-400">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}
