import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, CreditCard, FileCheck2, Landmark, Lock, RotateCcw, Unlock, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import { OdometerAmount } from '@/components/motion/OdometerAmount'
import { formatInr } from '@/lib/api'
import { EASE_OUT } from '@/lib/motion'
import { useOnStage } from '@/lib/use-on-stage'
import { Reveal } from './parts'

const AMOUNT = 5_000_000 // ₹50,000 in paise

type Step = 0 | 1 | 2 | 3

const STEPS = [
  { n: 1, title: 'Lock', icon: Lock, body: 'The client funds a milestone. The money leaves the payment gateway and lands in an escrow account that belongs to that milestone alone.' },
  { n: 2, title: 'Deliver', icon: FileCheck2, body: 'The freelancer uploads the work. It is time-stamped and sealed, and a 72-hour review window starts for the client.' },
  { n: 3, title: 'Release', icon: Unlock, body: 'The client approves and the escrow pays the freelancer’s wallet. If the client stays silent, it releases when the window closes.' },
] as const

interface LedgerLine {
  side: string
  account: string
  amount: string
  tone: 'out' | 'in' | 'note'
}

const LEDGER: Record<Exclude<Step, 0>, { title: string; lines: [LedgerLine, LedgerLine] }> = {
  1: {
    title: 'Locked: from the gateway into escrow',
    lines: [
      { side: 'Out', account: 'Payment gateway · Aarav', amount: `−${formatInr(AMOUNT)}`, tone: 'out' },
      { side: 'In', account: 'Escrow · Brand identity', amount: `+${formatInr(AMOUNT)}`, tone: 'in' },
    ],
  },
  2: {
    title: 'Delivered: no money moves, the file is sealed',
    lines: [
      { side: 'Held', account: 'Escrow · Brand identity', amount: formatInr(AMOUNT), tone: 'note' },
      { side: 'Proof', account: 'Delivered file, sealed', amount: '72 h to review', tone: 'note' },
    ],
  },
  3: {
    title: 'Released: from escrow into the wallet',
    lines: [
      { side: 'Out', account: 'Escrow · Brand identity', amount: `−${formatInr(AMOUNT)}`, tone: 'out' },
      { side: 'In', account: 'Wallet · Priya Nair', amount: `+${formatInr(AMOUNT)}`, tone: 'in' },
    ],
  },
}

const LINE_TONE = {
  out: { side: 'text-rose-400', amount: 'text-rose-300' },
  in: { side: 'text-emerald-400', amount: 'text-emerald-300' },
  note: { side: 'text-zinc-400', amount: 'text-zinc-300' },
} as const

function balances(step: Step) {
  return {
    gateway: step >= 1 ? 0 : AMOUNT,
    escrow: step === 1 || step === 2 ? AMOUNT : 0,
    wallet: step === 3 ? AMOUNT : 0,
  }
}

const NODE_TONE = {
  zinc: { box: 'border-white/[0.22] bg-[#1A1A22]', icon: 'text-white' },
  indigo: { box: 'border-indigo-400/60 bg-[#191A2B]', icon: 'text-indigo-300' },
  emerald: { box: 'border-emerald-400/60 bg-[#11211D]', icon: 'text-emerald-300' },
} as const

/** Only colours change when a node lights up, so the beams always meet it at its middle. */
function Node({ icon: Icon, label, sub, paise, active, tone }: { icon: LucideIcon; label: string; sub: string; paise: number; active: boolean; tone: keyof typeof NODE_TONE }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center rounded-xl border px-1 py-4 text-center transition-colors duration-300',
        active ? NODE_TONE[tone].box : 'border-white/[0.08] bg-[#15151B]',
      )}
    >
      <Icon className={cn('size-5 transition-colors duration-300', active ? NODE_TONE[tone].icon : 'text-zinc-500')} strokeWidth={1.7} aria-hidden />
      <span className="mt-2.5 text-xs font-medium text-zinc-300">{label}</span>
      <OdometerAmount paise={paise} short className="mt-0.5 text-[15px] font-medium text-white tabular-nums" />
      <span className="mt-0.5 text-xs text-zinc-400">{sub}</span>
    </div>
  )
}

/** Edge to edge between two nodes: the track fills, then a light runs through it. Only transforms change. */
function Beam({ active, tone }: { active: boolean; tone: 'indigo' | 'emerald' }) {
  const reduce = useReducedMotion()
  return (
    <div className="relative h-0.5 self-center overflow-hidden bg-white/[0.12]" aria-hidden>
      <motion.span
        className={cn('absolute inset-0 origin-left', tone === 'indigo' ? 'bg-indigo-400' : 'bg-emerald-400')}
        initial={false}
        animate={{ scaleX: active ? 1 : 0 }}
        transition={{ duration: 0.6, ease: EASE_OUT }}
      />
      {active && !reduce && (
        <motion.span
          className="absolute inset-y-0 left-0 w-1/2 bg-linear-to-r from-transparent via-white to-transparent"
          initial={{ x: '-100%' }}
          animate={{ x: '200%' }}
          transition={{ duration: 1.1, ease: 'easeInOut', repeat: 2 }}
        />
      )}
    </div>
  )
}

/** `children` is the section heading: it sits above the three steps, which are the simulator's controls. */
export function EscrowSimulator({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const onStage = useOnStage(host)
  const [step, setStep] = useState<Step>(0)
  const [touched, setTouched] = useState(false)
  const b = balances(step)
  const entry = step === 0 ? null : LEDGER[step]

  // A gentle autoplay until the visitor takes over, only while somebody can see it.
  useEffect(() => {
    if (touched || reduce || !onStage) return
    const t = window.setTimeout(() => setStep((s) => ((s + 1) % 4) as Step), step === 0 ? 1400 : 2600)
    return () => window.clearTimeout(t)
  }, [step, touched, reduce, onStage])

  const choose = (s: Step) => {
    setTouched(true)
    setStep(s)
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-12 lg:grid-cols-2 lg:gap-16">
      <div>
        {children}
        <Reveal i={1}>
          <ol className="mt-8 space-y-2.5" aria-label="Escrow steps">
            {STEPS.map(({ n, title, icon: Icon, body }) => {
              const active = step === n
              const done = step > n
              return (
                <li key={n}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => choose(n)}
                    className={cn(
                      'relative flex w-full gap-3.5 rounded-xl border px-5 py-4 text-left transition-colors duration-200 outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      active ? 'border-white/[0.16] bg-[#17171E]' : 'border-white/[0.07] bg-[#101015] hover:border-white/[0.14] hover:bg-[#14141A]',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn('absolute inset-y-4 left-0 w-[3px] rounded-r-full transition-opacity duration-200', n === 3 ? 'bg-emerald-400' : 'bg-indigo-400', active ? 'opacity-100' : 'opacity-0')}
                    />
                    {done ? (
                      <CheckCircle2 className="mt-0.5 size-[18px] shrink-0 text-emerald-400" strokeWidth={1.8} aria-hidden />
                    ) : (
                      <Icon className={cn('mt-0.5 size-[18px] shrink-0 transition-colors duration-200', active ? 'text-white' : 'text-zinc-400')} strokeWidth={1.8} aria-hidden />
                    )}
                    <span className="min-w-0">
                      <span className={cn('block text-[15px] font-medium transition-colors duration-200', active ? 'text-white' : 'text-zinc-200')}>
                        {n}. {title}
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-zinc-400">{body}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </Reveal>
      </div>

      <Reveal i={1}>
        <div ref={host} className="rounded-2xl border border-white/[0.08] bg-[#101015] p-4 sm:p-6">
          <div className="flex min-h-8 items-center gap-2">
            <p className="min-w-0 text-sm font-medium text-white">
              Milestone 1 of 3 <span className="font-normal text-zinc-400 max-sm:block"><span className="max-sm:hidden">· </span>Brand identity</span>
            </p>
            <button
              type="button"
              onClick={() => choose(0)}
              aria-label="Reset the simulator"
              title="Reset"
              // Always takes its space, so the strip doesn't shift when it appears.
              className={cn(
                'relative ml-auto grid size-8 shrink-0 after:absolute after:-inset-1.5 place-items-center rounded-lg text-zinc-300 transition-[opacity,visibility,background-color,color] duration-150 outline-none hover:bg-white/[0.07] hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50',
                step === 3 ? 'visible opacity-100' : 'invisible opacity-0',
              )}
            >
              <RotateCcw className="size-4" aria-hidden />
            </button>
            <span className="flex shrink-0 items-center gap-1.5 text-xs leading-4 font-medium text-zinc-400">
              <span className="size-1.5 rounded-full bg-zinc-600" aria-hidden />
              Simulated
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-1.5" aria-hidden>
            {STEPS.map(({ n }) => (
              <span key={n} className="h-0.5 overflow-hidden rounded-full bg-white/[0.1]">
                <span
                  className={cn('block h-full origin-left transition-transform duration-500 ease-out', n === 3 ? 'bg-emerald-400' : 'bg-indigo-400', step >= n ? 'scale-x-100' : 'scale-x-0')}
                />
              </span>
            ))}
          </div>

          <div className="mt-6 grid grid-cols-[minmax(0,1fr)_1rem_minmax(0,1fr)_1rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1fr)_2.5rem_minmax(0,1fr)]">
            <Node icon={CreditCard} label="Gateway" sub="Aarav pays" paise={b.gateway} active={step === 0} tone="zinc" />
            <Beam active={step >= 1} tone="indigo" />
            <Node icon={Landmark} label="Escrow" sub={step === 2 ? 'In review' : step === 1 ? 'Locked' : 'Holds it'} paise={b.escrow} active={step === 1 || step === 2} tone="indigo" />
            <Beam active={step === 3} tone="emerald" />
            <Node icon={Wallet} label="Wallet" sub="Priya gets" paise={b.wallet} active={step === 3} tone="emerald" />
          </div>

          <div className="mt-6 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B0B0F]">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
              <span className="text-xs font-medium text-zinc-400">What moved</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300">
                <CheckCircle2 className="size-3.5" aria-hidden /> Balanced
              </span>
            </div>
            <div className="relative h-[178px] sm:h-[124px]">
              <AnimatePresence initial={false}>
                {entry ? (
                  <motion.div
                    key={step}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 px-4 py-3.5"
                  >
                    <p className="mb-2 text-[13px] text-zinc-400">{entry.title}</p>
                    {entry.lines.map((line, i) => (
                      <motion.div
                        key={line.side}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.08 + i * 0.1, duration: 0.3, ease: EASE_OUT }}
                        className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-3 py-1.5 text-[13px] sm:grid-cols-[2.5rem_minmax(0,1fr)_auto]"
                      >
                        <span className={cn('w-8 font-mono text-[11px] font-medium tracking-wider uppercase', LINE_TONE[line.tone].side)}>{line.side}</span>
                        <span className="min-w-0 truncate text-zinc-100">{line.account}</span>
                        <span className={cn('font-medium tabular-nums max-sm:col-start-2', LINE_TONE[line.tone].amount)}>{line.amount}</span>
                      </motion.div>
                    ))}
                  </motion.div>
                ) : (
                  <motion.p
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.15 }}
                    className="absolute inset-0 grid place-items-center px-6 text-center text-[13px] text-zinc-400"
                  >
                    <span>
                      Choose <strong className="font-medium text-white">1. Lock</strong> to move {formatInr(AMOUNT)} into escrow.
                    </span>
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>

          <p className="mt-4 text-[13px] text-zinc-400">Every rupee is in exactly one place at a time.</p>
        </div>
      </Reveal>
    </div>
  )
}
