import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion, useInView, useReducedMotion } from 'framer-motion'
import { CheckCircle2, ChevronRight, CircleDot, FileCheck2, Gavel, Lock, Scale, Timer } from 'lucide-react'
import { cn } from 'cn'
import { formatInr } from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { useMedia } from '@/lib/use-media'
import { EASE_OUT } from '../site-config'
import { MoneyRows, type MoneyRow } from '../MoneyRows'
import { DarkBand, Reveal } from '../parts'
import { PillLink } from '../SiteLayout'

const ITEMS = [
  {
    key: 'escrow',
    title: 'Milestone escrow',
    body: 'Split a project into milestones. Each one is locked in its own escrow account before work starts, so the freelancer can see the money is there and the client knows it only moves for finished work.',
  },
  {
    key: 'sla',
    title: 'Automatic release',
    body: 'Delivery starts a 72-hour review window. The client approves or asks for changes, up to twice. If they say nothing, the payment releases automatically when the window closes.',
  },
  {
    key: 'dispute',
    title: 'Fair disputes',
    body: 'Either side can raise a dispute while money is locked. A neutral arbitrator reads both sides and opens the delivered file, then releases or refunds. Nothing moves until they decide.',
  },
  {
    key: 'ledger',
    title: 'Clear money trail',
    body: 'Every payment shows where the money came from and where it went. Records are never edited, and you can check that the books balance at any time.',
  },
] as const

const AUTO_MS = 7000

function Glass({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-2xl border border-white/10 bg-white/[0.04] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-xl', className)}>{children}</div>
}

function EscrowPreview() {
  const rows = [
    { t: 'Discovery & moodboard', a: 1_500_000, s: 'Released', tone: 'text-emerald-300' },
    { t: 'Logo & identity system', a: 3_500_000, s: 'Locked', tone: 'text-[#a9b3ff]' },
    { t: 'Brand guidelines', a: 2_000_000, s: 'Awaiting funds', tone: 'text-mist-3' },
  ]
  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-mist-3">Contract value</p>
        <p className="mt-1 text-[2.2rem] leading-none font-medium tracking-[-0.03em] tabular">{formatInr(7_000_000)}</p>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div className="h-full bg-emerald-400/80" initial={{ width: 0 }} animate={{ width: '21%' }} transition={{ duration: 1, ease: EASE_OUT }} />
      </div>
      <ul className="divide-y divide-white/8">
        {rows.map((r, i) => (
          <motion.li key={r.t} className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 py-3 sm:grid-cols-[1.75rem_minmax(0,1fr)_auto_6rem]" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08, ease: EASE_OUT, duration: 0.6 }}>
            <span className="grid size-7 place-items-center rounded-full bg-white/8 text-xs text-mist-2 max-sm:row-span-2">{i + 1}</span>
            <span className="min-w-0 text-[15px]">{r.t}</span>
            <span className={cn('text-xs max-sm:order-last max-sm:col-start-2', r.tone)}>{r.s}</span>
            <span className="text-right text-[15px] tabular">{formatInr(r.a)}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  )
}

function SlaPreview() {
  const steps = [
    { icon: FileCheck2, label: 'Delivered', when: 'Mon 10:12' },
    { icon: Timer, label: 'Review window', when: '72 h' },
    { icon: CheckCircle2, label: 'Released', when: 'Thu 10:12' },
  ]
  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-mist-3">Releases automatically in</p>
          <p className="mt-1 text-[2.2rem] leading-none font-medium tracking-[-0.03em] whitespace-nowrap tabular">41h 18m</p>
        </div>
        <span className="rounded-full border border-white/10 px-3 py-1 text-xs whitespace-nowrap text-mist-2">Change requests used · 1 of 2</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#5266eb] to-[#a9b3ff]" initial={{ width: '0%' }} animate={{ width: '43%' }} transition={{ duration: 1.2, ease: EASE_OUT }} />
      </div>
      <ol className="grid grid-cols-3 gap-3">
        {steps.map((s, i) => (
          <motion.li key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1 }} className="min-w-0 rounded-xl border border-white/8 bg-white/[0.03] p-3">
            <s.icon className="size-4 text-[#a9b3ff]" aria-hidden />
            <p className="mt-3 text-sm">{s.label}</p>
            <p className="text-xs text-mist-3 tabular">{s.when}</p>
          </motion.li>
        ))}
      </ol>
    </div>
  )
}

function DisputePreview() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm text-amber-200">
        <Scale className="size-4" aria-hidden /> Open dispute · {formatInr(3_500_000)} locked
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          { who: 'Client · Aarav', say: '“The logo files are missing the vector source we agreed on.”' },
          { who: 'Freelancer · Priya', say: '“Vectors are in /source inside the zip, version 2.”' },
        ].map((x, i) => (
          <motion.div key={x.who} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.12 }} className="rounded-xl border border-white/8 bg-white/[0.03] p-3.5">
            <p className="text-xs text-mist-3">{x.who}</p>
            <p className="mt-2 text-sm leading-relaxed text-mist-2">{x.say}</p>
          </motion.div>
        ))}
      </div>
      <p className="flex items-center gap-2 text-xs text-mist-3">
        <CheckCircle2 className="size-3.5 shrink-0 text-emerald-300" aria-hidden /> Evidence · brand-v2.zip · Verified
      </p>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-400/15 px-4 text-sm text-emerald-200">
          <Gavel className="size-4" aria-hidden /> Release to freelancer
        </span>
        <span className="inline-flex h-9 items-center rounded-full border border-white/10 px-4 text-sm text-mist-2">Refund client</span>
      </div>
    </div>
  )
}

const TRAIL: readonly MoneyRow[] = [
  { action: 'Locked', milestone: 'Logo & identity system', from: 'Gateway', to: 'Escrow', paise: 3_500_000 },
  { action: 'Released', milestone: 'Logo & identity system', from: 'Escrow', to: 'Priya’s wallet', paise: 3_500_000 },
  { action: 'Locked', milestone: 'Brand guidelines', from: 'Gateway', to: 'Escrow', paise: 2_000_000 },
]

function LedgerPreview() {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-mist-3">Money trail</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/12 px-3 py-1 text-xs whitespace-nowrap text-emerald-200">
          <CircleDot className="size-3" aria-hidden /> Books balanced
        </span>
      </div>
      <div className="mt-4">
        <MoneyRows rows={TRAIL} />
      </div>
      <p className="mt-3 flex items-center gap-2 border-t border-white/8 pt-4 text-xs text-mist-3">
        <Lock className="size-3.5 shrink-0" aria-hidden /> Records are never edited.
      </p>
    </div>
  )
}

const PREVIEWS = [EscrowPreview, SlaPreview, DisputePreview, LedgerPreview]

/**
 * Dark product showcase: a hairline accordion beside a frosted preview that morphs. On wide screens it
 * plays by itself and both columns always reserve their tallest state, so the page below never moves.
 * On phones it waits for a tap and shows the preview inside the opened item.
 */
export function ProductShowcase() {
  const reduce = useReducedMotion()
  const wide = useMedia('(min-width: 1024px)')
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  // Plays only while it is on screen: changing steps off screen would cost layout work during every scroll.
  const stage = useRef<HTMLDivElement>(null)
  const inView = useInView(stage, { amount: 0.3 })
  const playing = wide && inView && !paused && !reduce

  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setActive((a) => (a + 1) % ITEMS.length), AUTO_MS)
    return () => window.clearTimeout(t)
  }, [active, playing])

  const Preview = PREVIEWS[active]

  return (
    // Starts on the colour the hero fades into, so no line shows between the two.
    <DarkBand id="product" className="bg-[linear-gradient(to_bottom,#0B0B0F,transparent_22rem)]">
      <div ref={stage} className="grid grid-cols-[minmax(0,1fr)] items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <div>
          <Reveal>
            <h2 className="display text-[2rem] text-mist sm:text-[2.75rem]">
              Every rupee has a place.
              <br />
              <span className="text-mist-3">From lock to release.</span>
            </h2>
          </Reveal>
          <LayoutGroup id="showcase">
          <ul className="mt-12 border-t border-white/15" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            {ITEMS.map((item, i) => {
              const open = i === active
              return (
                <li key={item.key} className="relative border-b border-white/10">
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`showcase-${item.key}`}
                    onClick={(e) => {
                      setActive(i)
                      setPaused(true)
                      // The item above closes as this one opens; keep the tapped heading on screen.
                      const heading = e.currentTarget
                      if (!wide) window.setTimeout(() => heading.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 460)
                    }}
                    className={cn('group -mx-3 flex w-[calc(100%+1.5rem)] scroll-mt-24 items-center gap-3 rounded-lg px-3 py-5 text-left text-[17px] transition-colors outline-none focus-visible:text-mist focus-visible:ring-3 focus-visible:ring-ring/60 sm:text-lg', open ? 'text-mist' : 'text-mist-2 hover:bg-white/[0.05] hover:text-mist')}
                  >
                    <span className="relative size-1.5 shrink-0" aria-hidden>
                      {open && <motion.span layoutId="showcase-dot" transition={GLIDE} className="absolute inset-0 rounded-full bg-mist" />}
                    </span>
                    {item.title}
                    {!open && <ChevronRight className="ml-auto size-4 shrink-0 text-mist-3 transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:text-mist" aria-hidden />}
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        id={`showcase-${item.key}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1, transition: { height: { duration: 0.42, ease: EASE_OUT }, opacity: { duration: 0.3, delay: 0.08 } } }}
                        exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.42, ease: EASE_OUT }, opacity: { duration: 0.14 } } }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)] pb-6 lg:pl-[18px]">
                          <p className="col-start-1 row-start-1 text-[16px] leading-relaxed text-mist-2 sm:text-[17px]">{item.body}</p>
                          {wide &&
                            ITEMS.filter((x) => x !== item).map((x) => (
                              <p key={x.key} className="invisible col-start-1 row-start-1 text-[16px] leading-relaxed sm:text-[17px]" aria-hidden>
                                {x.body}
                              </p>
                            ))}
                        </div>
                        {!wide && (
                          <Glass className="mb-6">
                            <Preview />
                          </Glass>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {open && playing && (
                    <motion.span key={active} className="absolute bottom-[-1px] left-0 h-px w-full origin-left bg-mist/70" initial={{ transform: 'scaleX(0)' }} animate={{ transform: 'scaleX(1)' }} transition={{ duration: AUTO_MS / 1000, ease: 'linear' }} aria-hidden />
                  )}
                </li>
              )
            })}
          </ul>
          </LayoutGroup>
          <PillLink to="/login" tone="light" size="lg" className="mt-8">
            Launch the workspace
          </PillLink>
        </div>

        {wide && (
        <Reveal i={1} className="relative">
          <div className="absolute -inset-10 -z-0 rounded-[48px] bg-[radial-gradient(60%_60%_at_60%_40%,rgba(82,102,235,0.22),transparent_70%)] blur-2xl" aria-hidden />
          <Glass className="relative p-8">
            <div className="mb-6 flex items-center justify-between text-xs text-mist-3">
              <span>Brand identity · Aarav → Priya</span>
              <span className="rounded-full border border-white/10 px-2.5 py-0.5">{ITEMS[active].title}</span>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)]">
            {PREVIEWS.map((Sizer, i) => (
              <div key={i} className="invisible col-start-1 row-start-1" aria-hidden>
                <Sizer />
              </div>
            ))}
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                className="col-start-1 row-start-1"
                initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(8px)' }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
              >
                <Preview />
              </motion.div>
            </AnimatePresence>
            </div>
          </Glass>
        </Reveal>
        )}
      </div>
    </DarkBand>
  )
}
