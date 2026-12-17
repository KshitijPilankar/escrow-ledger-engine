import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, CreditCard, FileCheck2, Landmark, Lock, RotateCcw, Unlock, Wallet } from 'lucide-react'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { formatInr } from '@/lib/api'

const AMOUNT = 5_000_000 // ₹50,000 in paise

type Step = 0 | 1 | 2 | 3

const STEPS = [
  { n: 1 as const, label: 'Lock', icon: Lock },
  { n: 2 as const, label: 'Deliver', icon: FileCheck2 },
  { n: 3 as const, label: 'Release', icon: Unlock },
]

interface LedgerLine {
  side: string
  account: string
  amount: string
  tone: 'out' | 'in' | 'note'
}

const LEDGER: Record<Exclude<Step, 0>, { title: string; lines: [LedgerLine, LedgerLine] }> = {
  1: {
    title: 'Lock · money leaves the gateway, arrives in escrow',
    lines: [
      { side: 'Debit', account: 'Payment gateway (Aarav)', amount: `−${formatInr(AMOUNT)}`, tone: 'out' },
      { side: 'Credit', account: 'Escrow · Brand identity', amount: `+${formatInr(AMOUNT)}`, tone: 'in' },
    ],
  },
  2: {
    title: 'Deliver · no money moves, proof is recorded',
    lines: [
      { side: 'Hold', account: 'Escrow · Brand identity', amount: formatInr(AMOUNT), tone: 'note' },
      { side: 'Proof', account: 'SHA-256 9f2c41e0…7ab3e1d4', amount: '72 h review', tone: 'note' },
    ],
  },
  3: {
    title: 'Release · money leaves escrow, arrives in the wallet',
    lines: [
      { side: 'Debit', account: 'Escrow · Brand identity', amount: `−${formatInr(AMOUNT)}`, tone: 'out' },
      { side: 'Credit', account: 'Wallet · Priya Nair', amount: `+${formatInr(AMOUNT)}`, tone: 'in' },
    ],
  },
}

function balances(step: Step) {
  return {
    gateway: step >= 1 ? 0 : AMOUNT,
    escrow: step === 1 || step === 2 ? AMOUNT : 0,
    wallet: step === 3 ? AMOUNT : 0,
  }
}

function Node({
  icon: Icon,
  label,
  sub,
  paise,
  active,
  tone,
}: {
  icon: typeof Lock
  label: string
  sub: string
  paise: number
  active: boolean
  tone: 'slate' | 'primary' | 'success'
}) {
  const ring = tone === 'primary' ? 'ring-primary/40 bg-accent' : tone === 'success' ? 'ring-emerald-400/60 bg-emerald-50' : 'ring-border bg-muted'
  const icon = tone === 'primary' ? 'text-primary' : tone === 'success' ? 'text-emerald-600' : 'text-slate-600'
  return (
    <motion.div
      animate={{ scale: active ? 1.04 : 1, y: active ? -2 : 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      className={cn('relative z-10 flex min-w-0 flex-1 flex-col items-center rounded-2xl bg-white px-2 py-3 text-center ring-1 shadow-sm sm:px-3', active ? ring : 'ring-border')}
    >
      <span className={cn('grid size-9 place-items-center rounded-xl ring-1', ring)}>
        <Icon className={cn('size-4.5', icon)} aria-hidden />
      </span>
      <span className="mt-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{label}</span>
      <AnimatedInr paise={paise} short className="tabular font-heading text-[15px] font-medium text-foreground" />
      <span className="text-[10.5px] text-muted-foreground">{sub}</span>
    </motion.div>
  )
}

function Beam({ active, color }: { active: boolean; color: string }) {
  const reduce = useReducedMotion()
  return (
    <div className="relative h-1 w-4 flex-none self-center overflow-hidden rounded-full bg-border sm:w-8" aria-hidden>
      <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: color }} initial={false} animate={{ width: active ? '100%' : '0%' }} transition={{ duration: 0.6, ease: 'easeOut' }} />
      {active && !reduce && (
        <motion.span
          key={String(active)}
          className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-white shadow-[0_0_0_3px_var(--primary)]"
          initial={{ left: '-10%' }}
          animate={{ left: '110%' }}
          transition={{ duration: 1.1, ease: 'easeInOut', repeat: 2 }}
        />
      )}
    </div>
  )
}

export function EscrowSimulator() {
  const reduce = useReducedMotion()
  const [step, setStep] = useState<Step>(0)
  const [touched, setTouched] = useState(false)
  const b = balances(step)

  // A gentle autoplay until the visitor takes over.
  useEffect(() => {
    if (touched || reduce) return
    const t = window.setTimeout(() => setStep((s) => ((s + 1) % 4) as Step), step === 0 ? 1400 : 2600)
    return () => window.clearTimeout(t)
  }, [step, touched, reduce])

  const choose = (s: Step) => {
    setTouched(true)
    setStep(s)
  }

  const entry = step === 0 ? null : LEDGER[step]

  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[28px] bg-gradient-to-br from-primary/15 via-sky-200/20 to-emerald-200/20 blur-2xl" aria-hidden />
      <div className="rounded-3xl border bg-white/90 p-5 shadow-[0_24px_60px_-20px_rgba(30,50,120,0.25)] backdrop-blur sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-heading text-sm font-medium">Live escrow simulator</p>
            <p className="text-xs text-muted-foreground">Brand identity · milestone 1 of 3</p>
          </div>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 ring-1 ring-amber-200">Simulated</span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-muted p-1" role="tablist" aria-label="Escrow steps">
          {STEPS.map(({ n, label, icon: Icon }) => {
            const active = step === n
            const done = step > n
            return (
              <button
                key={n}
                role="tab"
                aria-selected={active}
                onClick={() => choose(n)}
                className={cn(
                  'relative flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active ? 'text-primary' : done ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {active && <motion.span layoutId="sim-tab" className="absolute inset-0 rounded-lg bg-white shadow-sm" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                <span className="relative flex items-center gap-1.5">
                  {done ? <CheckCircle2 className="size-3.5 text-emerald-600" aria-hidden /> : <Icon className="size-3.5" aria-hidden />}
                  {n}. {label}
                </span>
              </button>
            )
          })}
        </div>

        <div className="mt-5 flex items-stretch">
          <Node icon={CreditCard} label="Gateway" sub="Aarav pays" paise={b.gateway} active={step === 0 || step === 1} tone="slate" />
          <Beam active={step >= 1} color="var(--primary)" />
          <Node icon={Landmark} label="Escrow" sub={step === 2 ? 'In review' : 'Locked'} paise={b.escrow} active={step === 1 || step === 2} tone="primary" />
          <Beam active={step === 3} color="var(--success)" />
          <Node icon={Wallet} label="Wallet" sub="Priya gets" paise={b.wallet} active={step === 3} tone="success" />
        </div>

        <div className="mt-5 min-h-[118px] overflow-hidden rounded-xl border bg-slate-50/70">
          <div className="flex items-center justify-between border-b bg-white/70 px-3 py-1.5">
            <span className="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">Double-entry ledger</span>
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-700">
              <CheckCircle2 className="size-3" aria-hidden /> Σ = ₹0.00
            </span>
          </div>
          <AnimatePresence mode="popLayout" initial={false}>
            {entry ? (
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -24 }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className="px-3 py-2"
              >
                <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{entry.title}</p>
                {entry.lines.map((line, i) => (
                  <motion.div
                    key={line.side}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.12 + i * 0.12 }}
                    className="flex items-center gap-2 py-0.5 text-xs"
                  >
                    <span
                      className={cn(
                        'w-12 shrink-0 rounded px-1.5 py-0.5 text-center text-[10px] font-semibold',
                        line.tone === 'out' ? 'bg-rose-50 text-rose-700' : line.tone === 'in' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600',
                      )}
                    >
                      {line.side}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{line.account}</span>
                    <span className={cn('tabular shrink-0 font-semibold', line.tone === 'out' ? 'text-rose-700' : line.tone === 'in' ? 'text-emerald-700' : 'text-slate-600')}>
                      {line.amount}
                    </span>
                  </motion.div>
                ))}
              </motion.div>
            ) : (
              <motion.p key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="px-3 py-6 text-center text-xs text-muted-foreground">
                Click <strong className="text-foreground">1. Lock</strong> to move {formatInr(AMOUNT)} into escrow.
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>Every rupee is in exactly one place at a time.</span>
          <button type="button" onClick={() => choose(0)} className="inline-flex items-center gap-1 rounded font-medium hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 outline-none">
            <RotateCcw className="size-3" aria-hidden /> Reset
          </button>
        </div>
      </div>
    </div>
  )
}
