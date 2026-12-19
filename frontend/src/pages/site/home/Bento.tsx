import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from 'framer-motion'
import { BadgeCheck, CheckCircle2, FileText, Printer, Timer } from 'lucide-react'
import { cn } from 'cn'
import { Slider } from '@/components/ui/slider'
import { formatInr } from '@/lib/api'
import { useMedia } from '@/lib/use-media'
import { LightBand, SectionHead } from '../parts'
import { EASE_OUT } from '../site-config'

/* ------------------------------------------------------------ card deck */

/** Where each card sits in the stacked deck, as an offset from its own grid slot. */
const DECK = [
  { x: '24%', y: '18%', rotate: -7, z: 4 },
  { x: '-24%', y: '14%', rotate: 6, z: 3 },
  { x: '22%', y: '-18%', rotate: 5, z: 2 },
  { x: '-22%', y: '-14%', rotate: -6, z: 1 },
] as const

type Deck = { progress: MotionValue<number>; fan: boolean; settled: boolean }

/**
 * One card of the deck. Three nested layers, so no two animations write the same property: the outer one
 * is scrubbed by scroll, the middle one does the mobile fade-up, the inner one lifts on hover. Shadows are
 * pre-painted layers that only change opacity, so nothing repaints while scrolling.
 */
function DeckCard({ i, deck, title, text, children }: { i: number; deck: Deck; title: string; text: string; children: ReactNode }) {
  const { progress, fan, settled } = deck
  const from = DECK[i]
  const x = useTransform(progress, [0, 1], [fan ? from.x : '0%', '0%'])
  const y = useTransform(progress, [0, 1], [fan ? from.y : '0%', '0%'])
  const rotate = useTransform(progress, [0, 1], [fan ? from.rotate : 0, 0])
  const scale = useTransform(progress, [0, 1], [fan ? 0.94 : 1, 1])
  const stackShadow = useTransform(progress, [0, 1], [fan ? 1 : 0, 0])

  return (
    <motion.div style={{ x, y, rotate, scale, zIndex: from.z, willChange: fan ? 'transform' : 'auto' }} className="relative min-w-0">
      <motion.div
        className="group h-full"
        variants={{ hidden: { opacity: 0, y: 16 }, visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_OUT } } }}
        initial={fan ? false : 'hidden'}
        {...(fan ? { animate: 'visible' } : { whileInView: 'visible', viewport: { once: true, margin: '-60px' } })}
      >
        <article className={cn('relative h-full transition-transform duration-300 ease-out', settled && 'motion-safe:group-hover:-translate-y-1')}>
          <motion.span
            aria-hidden
            style={{ opacity: stackShadow }}
            className="pointer-events-none absolute inset-0 rounded-2xl shadow-[0_2px_6px_rgba(42,41,36,0.08),0_28px_56px_-20px_rgba(42,41,36,0.32)]"
          />
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-0 rounded-2xl opacity-0 shadow-[0_24px_44px_-24px_rgba(42,41,36,0.3)] transition-opacity duration-300',
              settled && 'group-hover:opacity-100',
            )}
          />
          <div className="relative flex h-full flex-col rounded-2xl border border-ink/8 bg-[#F4F4F2] p-6 lg:p-8">
            <div className="@container flex min-h-[248px] flex-1 flex-col justify-center">{children}</div>
            <div className="mt-8">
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

function Proof() {
  return (
    <div className="mx-auto w-full max-w-[290px] rounded-lg bg-white p-5 shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent">
          <FileText className="size-5 text-primary" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] font-medium text-ink">brand-identity-v2.zip</p>
          <p className="text-xs text-ink-2">Uploaded Mon, 10:12 am</p>
        </div>
      </div>
      <p className="mt-5 flex items-center gap-2 border-t border-ink/10 pt-4 text-[13px] font-medium whitespace-nowrap text-emerald-700">
        <BadgeCheck className="size-4 shrink-0" aria-hidden /> Verified · unchanged since upload
      </p>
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

/** ₹10,000 does not divide by three; the parts still add up to it. */
const SPLIT = [333_333, 333_333, 333_334]

function ExactSplit() {
  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-ink-2">{formatInr(SPLIT.reduce((s, p) => s + p, 0))} split across three milestones</p>
      <ul className="grid gap-2 @sm:grid-cols-3">
        {SPLIT.map((paise, i) => (
          <li key={i} className="flex items-baseline justify-between gap-3 rounded-lg bg-white px-4 py-3 @sm:block @sm:px-3 @md:px-4">
            <span className="text-xs text-ink-2">Milestone {i + 1}</span>
            <span className="block text-lg font-medium tracking-[-0.02em] text-ink tabular @sm:mt-1 @md:text-xl">{formatInr(paise)}</span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink/10 pt-4">
        <span className="text-sm text-ink-2">Adds up to</span>
        <span className="flex items-center gap-2 text-xl font-medium tracking-[-0.02em] text-ink tabular">
          <CheckCircle2 className="size-4 text-emerald-700" aria-hidden /> {formatInr(SPLIT.reduce((s, p) => s + p, 0))}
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
    title: 'Exact to the paisa',
    text: 'Nothing is rounded away between accounts. What the client locks is what the freelancer receives.',
    Visual: ExactSplit,
  },
]

export function Bento() {
  const reduce = useReducedMotion()
  const desktop = useMedia('(min-width: 768px)')
  const fan = desktop && !reduce

  const gridRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: gridRef, offset: ['start 88%', 'center 52%'] })
  // skipInitialAnimation: a reload part-way down the page starts in place instead of replaying the deal.
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 24, mass: 0.6, skipInitialAnimation: true })
  // Cards only lift on hover once they have landed.
  const [landed, setLanded] = useState(false)
  useMotionValueEvent(progress, 'change', (p) => setLanded(p > 0.98))
  const deck: Deck = { progress, fan, settled: !fan || landed }

  return (
    <LightBand id="features">
      <SectionHead eyebrow="Built for the handover" title="The moment money changes hands, handled with care.">
        Three things decide whether a freelance payment feels safe: a deadline that cannot be dodged, proof that cannot be swapped, and a receipt that holds up.
      </SectionHead>
      <div ref={gridRef} className="relative isolate mt-16 grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
        {CARDS.map(({ title, text, Visual }, i) => (
          <DeckCard key={title} i={i} deck={deck} title={title} text={text}>
            <Visual />
          </DeckCard>
        ))}
      </div>
    </LightBand>
  )
}
