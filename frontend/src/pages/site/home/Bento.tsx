import { useCallback, useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import {
  AnimatePresence,
  cubicBezier,
  motion,
  useInView,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion'
import { BadgeCheck, CheckCircle2, FileText, Printer, RotateCw, ScanLine, Timer } from 'lucide-react'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Badge } from '@/components/ui/badge'
import { Slider } from '@/components/ui/slider'
import { formatInr } from '@/lib/api'
import { useMedia } from '@/lib/use-media'
import { LightBand, SectionHead } from '../parts'
import { EASE_OUT } from '../site-config'

/* ------------------------------------------------------------ card deck */

/** Where the stage pins: clear of the 72 px site header. */
const PIN_TOP = 88
/** Half the grid gap (gap-6). Half a card plus this is the distance from a slot to the centre of the grid. */
const HALF_GAP = 12
/** Share of the pinned scroll one card takes to reach its slot, and how long the next one waits. */
const DEAL = 0.62
const DEAL_STAGGER = 0.08
/** The pile arrives this much (px) higher, close under the heading, and settles as the stage pins. */
const ARRIVE_LIFT = 110
const DEAL_EASE = cubicBezier(0.45, 0, 0.15, 1)

/**
 * The pile, top card first. `sx`/`sy` point from the card's grid slot to the centre of the grid; `dx`/`dy`
 * (px) and `rotate` make it look stacked by hand. Cards further down are a step smaller.
 */
const PILE = [
  { sx: 1, sy: 1, dx: 0, dy: 0, rotate: -3, scale: 0.92, z: 4 },
  { sx: -1, sy: 1, dx: 14, dy: 8, rotate: 5, scale: 0.9, z: 3 },
  { sx: 1, sy: -1, dx: -16, dy: 14, rotate: -9, scale: 0.88, z: 2 },
  { sx: -1, sy: -1, dx: 8, dy: 22, rotate: 10, scale: 0.86, z: 1 },
] as const

type Deck = {
  /** 0 while the stage arrives, 1 when the pinned scroll is used up. */
  progress: MotionValue<number>
  /** Extra vertical offset (px) that keeps the pile in the middle of what is visible. */
  pileY: MotionValue<number>
  fan: boolean
  settled: boolean
}

/**
 * One card of the deck. Three nested layers, so no two animations write the same property: the outer one
 * is scrubbed by scroll, the middle one does the mobile fade-up, the inner one lifts on hover. Shadows are
 * pre-painted layers that only change opacity, so nothing repaints while scrolling.
 */
function DeckCard({ i, deck, title, text, Visual }: { i: number; deck: Deck; title: string; text: string; Visual: (p: { active: boolean }) => ReactNode }) {
  const { progress, pileY, fan, settled } = deck
  const reduce = useReducedMotion()
  const pile = PILE[i]
  const start = 0.05 + i * DEAL_STAGGER
  /** How much of the pile position is left: 1 in the pile, 0 in the grid. */
  const left = useTransform(progress, (p) => (fan ? 1 - DEAL_EASE(Math.min(1, Math.max(0, (p - start) / DEAL))) : 0))
  const x = useTransform(left, (k) => `calc(${50 * pile.sx * k}% + ${(HALF_GAP * pile.sx + pile.dx) * k}px)`)
  const y = useTransform([left, pileY], ([k, py]: number[]) => `calc(${50 * pile.sy * k}% + ${(HALF_GAP * pile.sy + pile.dy + py) * k}px)`)
  const rotate = useTransform(left, (k) => pile.rotate * k)
  const scale = useTransform(left, (k) => 1 - (1 - pile.scale) * k)

  // In the deck a card plays its sequence once it has landed; in the plain grid, once it scrolls into view.
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true, amount: 0.6 })

  return (
    <motion.div ref={ref} style={{ x, y, rotate, scale, zIndex: pile.z, willChange: fan ? 'transform' : 'auto' }} className="relative min-w-0">
      <motion.div
        className="group h-full"
        variants={{ hidden: { opacity: 0, y: reduce ? 0 : 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } } }}
        initial={fan ? false : 'hidden'}
        {...(fan ? { animate: 'visible' } : { whileInView: 'visible', viewport: { once: true, margin: '-60px' } })}
      >
        <article className={cn('relative h-full transition-transform duration-300 ease-out', settled && 'motion-safe:group-hover:-translate-y-1')}>
          <motion.span
            aria-hidden
            style={{ opacity: left }}
            className="pointer-events-none absolute inset-0 rounded-2xl shadow-[0_1px_2px_rgba(42,41,36,0.1),0_10px_20px_-8px_rgba(42,41,36,0.18),0_36px_64px_-24px_rgba(42,41,36,0.38)]"
          />
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 rounded-2xl opacity-0 shadow-[0_24px_44px_-24px_rgba(42,41,36,0.3)] transition-opacity duration-300',
              settled && 'group-hover:opacity-100',
            )}
          />
          <div className="relative flex h-full flex-col rounded-2xl border border-ink/8 bg-[#F4F4F2] p-6 lg:p-7">
            <div className="@container flex min-h-[212px] flex-1 flex-col justify-center">
              <Visual active={fan ? settled : seen} />
            </div>
            <div className="mt-6">
              <h3 className="text-xl font-medium tracking-[-0.015em] text-ink">{title}</h3>
              <p className="mt-2 max-w-[34rem] text-[16px] leading-relaxed text-ink-2">{text}</p>
            </div>
          </div>
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 rounded-2xl border border-ink/15 opacity-0 transition-opacity duration-300',
              settled && 'group-hover:opacity-100',
            )}
          />
        </article>
      </motion.div>
    </motion.div>
  )
}

/* ------------------------------------------------------------ review window */

function ReviewWindow() {
  const [hours, setHours] = useState(30)
  const released = hours >= 72
  const left = Math.max(0, 72 - hours)
  return (
    <div className="flex flex-1 flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-ink-2">Logo & identity system · {formatInr(3_500_000)}</p>
          <AnimatePresence mode="wait">
            <motion.p
              key={released ? 'r' : 'w'}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mt-2 text-[2rem] leading-none font-medium tracking-[-0.03em] text-ink tabular sm:text-[2.5rem]"
            >
              {released ? 'Released' : `${left}h left`}
            </motion.p>
          </AnimatePresence>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors',
            released ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-ink',
          )}
        >
          {released ? <CheckCircle2 className="size-4" aria-hidden /> : <Timer className="size-4" aria-hidden />}
          {released ? 'Paid to Priya automatically' : 'Waiting for Aarav to review'}
        </span>
      </div>

      <div className="mt-10">
        <Slider min={0} max={72} step={1} value={[hours]} onValueChange={([v]) => setHours(v)} aria-label="Hours since delivery" />
        <div className="mt-3 flex justify-between gap-3 text-xs text-ink-2 tabular">
          <span>Delivered</span>
          <span>{released ? 'Window closed' : `${hours} h since delivery`}</span>
          <span>72 h</span>
        </div>
        <p className="mt-2 text-center text-xs text-ink-2">Drag to move time forward</p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ proof of delivery */

const SWEEP_S = 1.1
const POP = { type: 'spring', stiffness: 420, damping: 22 } as const

/** Checks the file's seal once when the card arrives, and again whenever someone presses Re-verify. */
function Proof({ active }: { active: boolean }) {
  const reduce = useReducedMotion()
  // 0 until the card is on show; every later value is one run of the check.
  const [run, setRun] = useState(0)
  const [verified, setVerified] = useState(false)

  useEffect(() => {
    if (active) setRun((r) => r || 1)
  }, [active])

  useEffect(() => {
    if (run === 0) return
    setVerified(false)
    const t = window.setTimeout(() => setVerified(true), reduce ? 400 : SWEEP_S * 1000 + 150)
    return () => window.clearTimeout(t)
  }, [run, reduce])

  return (
    <div className="mx-auto w-full max-w-[380px]">
      <div className="relative rounded-lg bg-white shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
        <div className="relative flex items-center gap-3 overflow-hidden rounded-lg p-5">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent">
            <FileText className="size-5 text-primary" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-medium text-ink">brand-identity-v2.zip</p>
            <p className="text-xs text-ink-2">Uploaded Mon, 10:12 am</p>
          </div>
          {run > 0 && !verified && !reduce && (
            <motion.span
              key={run}
              aria-hidden
              initial={{ x: '-100%' }}
              animate={{ x: '100%' }}
              transition={{ duration: SWEEP_S, ease: [0.5, 0, 0.3, 1] }}
              className="pointer-events-none absolute inset-0"
            >
              {/* The bright edge leads; the tint trails behind it. */}
              <span className="absolute inset-y-0 right-0 w-2/5 border-r-2 border-emerald-500 bg-gradient-to-r from-emerald-400/0 to-emerald-400/20" />
            </motion.span>
          )}
        </div>
        <motion.span
          aria-hidden
          initial={false}
          animate={{ opacity: verified ? 1 : 0 }}
          transition={{ duration: verified ? 0.35 : 0.15 }}
          className="pointer-events-none absolute inset-0 rounded-lg border border-emerald-600/50"
        />
      </div>

      <div className="mt-4 flex flex-col items-start gap-3 @sm:flex-row @sm:items-center @sm:justify-between">
        {/* Announced only after someone asks for a check, not while they scroll past. */}
        <span aria-live={run > 1 ? 'polite' : 'off'} className="flex h-7 items-center">
          <motion.span key={verified ? 'ok' : 'checking'} initial={reduce ? false : { opacity: 0, scale: verified ? 0.8 : 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={POP} className="flex origin-left">
            <Badge className={cn('h-7 gap-1.5 px-2.5 text-[13px]', verified ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-ink-2')}>
              {verified ? <BadgeCheck aria-hidden /> : <ScanLine aria-hidden />}
              {verified ? 'Verified · unchanged since upload' : 'Checking seal…'}
            </Badge>
          </motion.span>
        </span>
        <button
          type="button"
          aria-disabled={!verified}
          onClick={() => verified && setRun((r) => r + 1)}
          className={cn(
            'relative inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-ink/15 bg-white px-3 text-[13px] font-medium text-ink outline-none transition-opacity duration-200 before:absolute before:-inset-2 hover:border-ink/30 focus-visible:ring-3 focus-visible:ring-ring/60',
            !verified && 'cursor-default opacity-50',
          )}
        >
          <motion.span className="flex" initial={false} animate={{ rotate: reduce ? 0 : Math.max(0, run - 1) * 360 }} transition={{ duration: 0.7, ease: EASE_OUT }}>
            <RotateCw className="size-3.5" aria-hidden />
          </motion.span>
          Re-verify
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ receipt */

function Receipt() {
  return (
    <motion.div whileHover={{ y: -6, rotate: -1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className="mx-auto w-full max-w-[250px] rounded-lg bg-white p-5 shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
      <div className="flex items-center justify-between">
        <p className="text-xs tracking-[0.14em] text-ink-2 uppercase">Escrow receipt</p>
        <Printer className="size-3.5 text-ink-2" aria-hidden />
      </div>
      <p className="mt-4 text-sm text-ink-2">Released to Priya Nair</p>
      <p className="text-2xl font-medium tracking-[-0.02em] text-ink tabular">{formatInr(3_500_000)}</p>
      <div className="mt-4 space-y-1.5 border-t border-dashed border-ink/15 pt-3 text-xs text-ink-2">
        <p className="flex justify-between">
          <span>Milestone</span>
          <span className="text-ink">Logo &amp; identity</span>
        </p>
        <p className="flex justify-between">
          <span>Fee</span>
          <span className="text-ink tabular">₹0.00</span>
        </p>
        <p className="flex justify-between">
          <span>Status</span>
          <span className="text-emerald-700">Receipt ready</span>
        </p>
      </div>
    </motion.div>
  )
}

/* ------------------------------------------------------------ exact amounts */

const TOTAL = 1_000_000
const COUNTS = [2, 3, 4] as const

/** Splits a total into whole paise; the last part takes the remainder, so the parts always add up to it. */
function splitPaise(total: number, n: number): number[] {
  const part = Math.floor(total / n)
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - part * (n - 1) : part))
}

function ExactSplit() {
  const reduce = useReducedMotion()
  const [count, setCount] = useState<number>(3)
  const [before, setBefore] = useState<number | null>(null)
  const parts = splitPaise(TOTAL, count)
  const pulse = before !== null && !reduce

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-ink-2">Split {formatInr(TOTAL)} across</p>
        <div className="flex items-center gap-2.5">
          <div role="group" aria-label="Number of milestones" className="relative grid grid-cols-3 rounded-full border border-ink/10 bg-ink/[0.06] p-0.5">
            <motion.span
              aria-hidden
              initial={false}
              animate={{ x: `${COUNTS.findIndex((c) => c === count) * 100}%` }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }}
              className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-full bg-white shadow-[0_1px_3px_rgba(42,41,36,0.18)]"
            />
            {COUNTS.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === count}
                onClick={() => {
                  if (c === count) return
                  setBefore(count)
                  setCount(c)
                }}
                className={cn(
                  'relative h-7 w-10 rounded-full text-[13px] font-medium tabular outline-none before:absolute before:inset-x-0 before:-inset-y-2 focus-visible:ring-3 focus-visible:ring-ring/60',
                  c === count ? 'text-ink' : 'text-ink-2 hover:text-ink',
                )}
              >
                {c}
              </button>
            ))}
          </div>
          <span className="text-sm text-ink-2">milestones</span>
        </div>
      </div>

      {/* Fixed height for every split, so switching never moves the page. */}
      <ul
        className={cn(
          'grid h-[136px] auto-rows-fr grid-cols-2 gap-2 @lg:h-[72px]',
          count === 2 && '@lg:grid-cols-2',
          count === 3 && '@lg:grid-cols-3',
          count === 4 && '@lg:grid-cols-4',
        )}
      >
        {parts.map((paise, i) => (
          <motion.li
            key={i}
            initial={pulse ? { opacity: 0, scale: 0.96 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className={cn('flex min-w-0 flex-col justify-center rounded-lg bg-white px-3', count === 3 && i === 2 && 'col-span-2 @lg:col-span-1')}
          >
            <span className="text-xs text-ink-2">Milestone {i + 1}</span>
            <AnimatedInr paise={paise} from={before ? TOTAL / before : undefined} className="mt-0.5 block text-lg font-medium tracking-[-0.02em] text-ink tabular" />
          </motion.li>
        ))}
      </ul>

      <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink/10 pt-3">
        <span className="text-sm text-ink-2">Adds up to</span>
        <span className="flex items-center gap-2 text-xl font-medium tracking-[-0.02em] text-ink tabular">
          <span className="relative grid size-4 place-items-center">
            {pulse && (
              <motion.span
                key={`ring-${count}`}
                aria-hidden
                initial={{ opacity: 0.5, scale: 1 }}
                animate={{ opacity: 0, scale: 2.2 }}
                transition={{ duration: 0.7, ease: EASE_OUT }}
                className="absolute inset-0 rounded-full border border-emerald-600"
              />
            )}
            <motion.span key={count} initial={pulse ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 13 }} className="flex">
              <CheckCircle2 className="size-4 text-emerald-700" aria-hidden />
            </motion.span>
          </span>
          {formatInr(parts.reduce((sum, p) => sum + p, 0))}
        </span>
      </p>
    </div>
  )
}

/* ------------------------------------------------------------ section */

const CARDS = [
  {
    title: 'Review windows that end on time',
    text: 'Silence is not a way to avoid paying. When the window closes, the payment releases automatically and both sides can see it happened.',
    Visual: ReviewWindow,
  },
  {
    title: 'Proof of delivery',
    text: 'Every upload is time-stamped and sealed. If there is a dispute, the arbitrator opens exactly the file that was delivered.',
    Visual: Proof,
  },
  {
    title: 'Instant INR receipts',
    text: 'Every release and refund comes with a certificate you can print or save, laid out like a bank statement.',
    Visual: Receipt,
  },
  {
    title: 'Zero rounding loss',
    text: 'Nothing is rounded away between accounts. What the client locks is what the freelancer receives.',
    Visual: ExactSplit,
  },
]

export function Bento() {
  const reduce = useReducedMotion()
  const desktop = useMedia('(min-width: 768px)')
  const fan = desktop && !reduce

  const runwayRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // The runway is one viewport tall and starts level with the stage, so its travel past the pin line is exactly the pinned scroll.
  const { scrollYProgress } = useScroll({ target: runwayRef, offset: [`start ${PIN_TOP}px`, `end ${PIN_TOP}px`] })
  // skipInitialAnimation: a reload part-way down the page starts in place instead of replaying the deal.
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.6, skipInitialAnimation: true })

  // A grid taller than the window would put the pile's centre below the middle of the screen: lift it back.
  const centre = useMotionValue(0)
  const { scrollYProgress: arrival } = useScroll({ target: runwayRef, offset: ['start end', `start ${PIN_TOP}px`] })
  const pileY = useTransform([centre, arrival], ([c, a]: number[]) => c - ARRIVE_LIFT * (1 - a))
  useEffect(() => {
    const stage = stageRef.current
    if (!stage || !fan) return
    const measure = () => centre.set(Math.min(0, (window.innerHeight - PIN_TOP - 24 - stage.offsetHeight) / 2))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(stage)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [fan, centre])

  // Cards only lift on hover, and only start their own sequences, once they have landed.
  const [landed, setLanded] = useState(false)
  const land = useCallback((p: number) => setLanded(p > 0.95), [])
  useMotionValueEvent(progress, 'change', land)
  useEffect(() => {
    const frame = requestAnimationFrame(() => land(progress.get()))
    return () => cancelAnimationFrame(frame)
  }, [land, progress])
  const deck: Deck = { progress, pileY, fan, settled: !fan || landed }

  // Tabbing into a card that is still covered by the pile deals the deck first, so focus is never hidden.
  const dealOnFocus = (e: FocusEvent<HTMLDivElement>) => {
    const runway = runwayRef.current
    if (!fan || landed || !runway || !e.target.matches(':focus-visible')) return
    window.scrollTo({ top: runway.getBoundingClientRect().bottom + window.scrollY - PIN_TOP, behavior: 'smooth' })
  }

  return (
    <LightBand id="features">
      <SectionHead eyebrow="Built for the handover" title="The moment money changes hands, handled with care.">
        Three things decide whether a freelance payment feels safe: a deadline that cannot be dodged, proof that cannot be swapped, and a receipt that holds up.
      </SectionHead>
      <div className={cn('relative', fan ? 'mt-8' : 'mt-16')}>
        <div ref={runwayRef} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-svh" />
        <div
          ref={stageRef}
          onFocusCapture={dealOnFocus}
          style={fan ? { top: PIN_TOP } : undefined}
          className={cn('isolate grid grid-cols-[minmax(0,1fr)] gap-6 md:auto-rows-fr md:grid-cols-2', fan ? 'sticky' : 'relative')}
        >
          {CARDS.map(({ title, text, Visual }, i) => (
            <DeckCard key={title} i={i} deck={deck} title={title} text={text} Visual={Visual} />
          ))}
        </div>
        {fan && <div aria-hidden className="h-svh" />}
      </div>
    </LightBand>
  )
}
