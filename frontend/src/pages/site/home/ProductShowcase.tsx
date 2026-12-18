import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, CircleDot, FileCheck2, Gavel, Lock, Scale, Timer } from 'lucide-react'
import { cn } from 'cn'
import { formatInr } from '@/lib/api'
import { GLIDE } from '@/lib/motion'
import { EASE_OUT } from '../site-config'
import { DarkBand, Reveal } from '../parts'

const ITEMS = [
  {
    key: 'escrow',
    title: 'Milestone Escrow',
    body: 'Split a project into milestones. Each one is locked in its own escrow account before work starts, so the freelancer can see the money is there and the client knows it only moves for finished work.',
  },
  {
    key: 'sla',
    title: 'Auto-Release SLA',
    body: 'Delivery starts a 72-hour review window. The client approves or asks for changes, up to twice. If they say nothing, the payment releases by itself when the window closes.',
  },
  {
    key: 'dispute',
    title: 'Dispute Arbitration',
    body: 'Either side can raise a dispute while money is locked. A neutral arbitrator reads both sides and the fingerprinted deliverable, then releases or refunds. Nothing moves until they decide.',
  },
  {
    key: 'ledger',
    title: 'Double-Entry Ledger',
    body: 'Every movement is a debit and a credit that sum to zero, written in whole paise. Balances are derived from entries, never edited, and an inspector re-checks the books live.',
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
          <motion.li key={r.t} className="flex items-center gap-3 py-3" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08, ease: EASE_OUT, duration: 0.6 }}>
            <span className="grid size-7 place-items-center rounded-full bg-white/8 text-xs text-mist-2">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-[15px]">{r.t}</span>
            <span className={cn('text-xs', r.tone)}>{r.s}</span>
            <span className="w-24 text-right text-[15px] tabular">{formatInr(r.a)}</span>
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
    { icon: CheckCircle2, label: 'Auto-release', when: 'Thu 10:12' },
  ]
  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <p className="text-sm text-mist-3">Releases automatically in</p>
          <p className="mt-1 text-[2.2rem] leading-none font-medium tracking-[-0.03em] tabular">41h 18m</p>
        </div>
        <span className="rounded-full border border-white/10 px-3 py-1 text-xs text-mist-2">Change requests used · 1 of 2</span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-white/10">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#5266eb] to-[#a9b3ff]" initial={{ width: '0%' }} animate={{ width: '43%' }} transition={{ duration: 1.2, ease: EASE_OUT }} />
      </div>
      <ol className="grid grid-cols-3 gap-3">
        {steps.map((s, i) => (
          <motion.li key={s.label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.1 }} className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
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
        <Scale className="size-4" aria-hidden /> Case #14 · {formatInr(3_500_000)} locked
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
      <p className="font-mono text-[11px] text-mist-3">Evidence · brand-v2.zip · SHA-256 4c58a7f2…19e3a4c7</p>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-400/15 px-4 text-sm text-emerald-200">
          <Gavel className="size-4" aria-hidden /> Release to freelancer
        </span>
        <span className="inline-flex h-9 items-center rounded-full border border-white/10 px-4 text-sm text-mist-2">Refund client</span>
      </div>
    </div>
  )
}

function LedgerPreview() {
  const rows = [
    ['FUND', 'Gateway', 'Escrow #31', 3_500_000],
    ['RELEASE', 'Escrow #31', 'Wallet · Priya', 3_500_000],
    ['FUND', 'Gateway', 'Escrow #32', 2_000_000],
  ] as const
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-sm text-mist-3">Money trail</p>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/12 px-3 py-1 text-xs text-emerald-200">
          <CircleDot className="size-3" aria-hidden /> Books balanced · Σ ₹0.00
        </span>
      </div>
      <div className="mt-4 overflow-hidden rounded-xl border border-white/8">
        <div className="grid grid-cols-[72px_1fr_1fr_auto] gap-3 bg-white/[0.04] px-3 py-2 text-[11px] text-mist-3">
          <span>Type</span>
          <span>Debit</span>
          <span>Credit</span>
          <span className="text-right">Amount</span>
        </div>
        {rows.map((r, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.12 + i * 0.12, ease: EASE_OUT, duration: 0.6 }}
            className="grid grid-cols-[72px_1fr_1fr_auto] items-center gap-3 border-t border-white/8 px-3 py-2.5 text-[13px]"
          >
            <span className="text-[11px] text-mist-3">{r[0]}</span>
            <span className="truncate text-rose-200/90">{r[1]}</span>
            <span className="truncate text-emerald-200/90">{r[2]}</span>
            <span className="text-right tabular">{formatInr(r[3])}</span>
          </motion.div>
        ))}
      </div>
      <p className="mt-4 flex items-center gap-2 text-xs text-mist-3">
        <Lock className="size-3.5" aria-hidden /> Rows are append-only. Balances are sums, never edits.
      </p>
    </div>
  )
}

const PREVIEWS = [EscrowPreview, SlaPreview, DisputePreview, LedgerPreview]

/** Dark product showcase: hairline accordion on the left, a frosted preview that morphs on the right. */
export function ProductShowcase() {
  const reduce = useReducedMotion()
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || reduce) return
    const t = window.setTimeout(() => setActive((a) => (a + 1) % ITEMS.length), AUTO_MS)
    return () => window.clearTimeout(t)
  }, [active, paused, reduce])

  const Preview = PREVIEWS[active]

  return (
    <DarkBand id="product">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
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
                    onClick={() => {
                      setActive(i)
                      setPaused(true)
                    }}
                    className={cn('flex w-full items-center gap-3 py-5 text-left text-[17px] transition-colors outline-none focus-visible:text-mist sm:text-lg', open ? 'text-mist' : 'text-mist-3 hover:text-mist-2')}
                  >
                    <span className="relative size-1.5 shrink-0" aria-hidden>
                      {open && <motion.span layoutId="showcase-dot" transition={GLIDE} className="absolute inset-0 rounded-full bg-mist" />}
                    </span>
                    {item.title}
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div
                        id={`showcase-${item.key}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1, transition: { height: { duration: 0.42, ease: EASE_OUT }, opacity: { duration: 0.3, delay: 0.08 } } }}
                        exit={{ height: 0, opacity: 0, transition: { height: { duration: 0.32, ease: EASE_OUT }, opacity: { duration: 0.14 } } }}
                        className="overflow-hidden"
                      >
                        <motion.p initial={{ y: -6 }} animate={{ y: 0 }} exit={{ y: -4 }} transition={{ duration: 0.42, ease: EASE_OUT }} className="pb-6 pl-[18px] text-[16px] leading-relaxed text-mist-2 sm:text-[17px]">
                          {item.body}
                        </motion.p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {open && !paused && !reduce && (
                    <motion.span key={active} className="absolute bottom-[-1px] left-0 h-px bg-mist/70" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: AUTO_MS / 1000, ease: 'linear' }} aria-hidden />
                  )}
                </li>
              )
            })}
          </ul>
          </LayoutGroup>
          <Link to="/login" className="mt-10 inline-block border-b border-mist/60 pb-0.5 text-[17px] text-mist transition-opacity hover:opacity-70">
            Launch the workspace
          </Link>
        </div>

        <Reveal i={1} className="relative">
          <div className="absolute -inset-10 -z-0 rounded-[48px] bg-[radial-gradient(60%_60%_at_60%_40%,rgba(82,102,235,0.22),transparent_70%)] blur-2xl" aria-hidden />
          <Glass className="relative min-h-[420px] p-6 sm:p-8">
            <div className="mb-6 flex items-center justify-between text-xs text-mist-3">
              <span>Brand identity · Aarav → Priya</span>
              <span className="rounded-full border border-white/10 px-2.5 py-0.5">{ITEMS[active].title}</span>
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={active}
                initial={{ opacity: 0, y: 12, filter: 'blur(8px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: -8, filter: 'blur(8px)' }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
              >
                <Preview />
              </motion.div>
            </AnimatePresence>
          </Glass>
        </Reveal>
      </div>
    </DarkBand>
  )
}
