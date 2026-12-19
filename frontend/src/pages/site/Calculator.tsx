import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { BadgePercent, Clock3, Lock, ShieldCheck } from 'lucide-react'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Slider } from '@/components/ui/slider'
import { GLIDE } from '@/lib/motion'
import { formatInrShort } from '@/lib/api'

export const MIN = 5_000
export const MAX = 500_000
const PRESETS = [25_000, 100_000, 250_000]

/** Even split in whole rupees; the last milestone carries any remainder, so the parts always sum exactly. */
function split(totalRupees: number, parts: number): number[] {
  const totalPaise = totalRupees * 100
  const each = Math.floor(totalRupees / parts) * 100
  return Array.from({ length: parts }, (_, i) => (i === parts - 1 ? totalPaise - each * (parts - 1) : each))
}

/** Controlled when `value` is given (the planner page shares it with the savings breakdown). */
export function EscrowCalculator({ value: controlled, onValueChange }: { value?: number; onValueChange?: (rupees: number) => void } = {}) {
  const [own, setOwn] = useState(120_000)
  const value = controlled ?? own
  const setValue = (v: number) => {
    setOwn(v)
    onValueChange?.(v)
  }
  const [parts, setParts] = useState(3)
  const amounts = useMemo(() => split(value, parts), [value, parts])
  const totalPaise = value * 100

  return (
    <div className="grid overflow-hidden rounded-xl bg-white ring-1 ring-ink/8 lg:grid-cols-[1.05fr_1fr]">
      <div className="p-6 sm:p-8">
        <label htmlFor="calc-value" className="text-sm font-semibold text-muted-foreground">
          Project value
        </label>
        <p className="mt-1 font-heading text-4xl font-medium tracking-tight tabular">
          <AnimatedInr paise={totalPaise} short />
        </p>
        <Slider
          id="calc-value"
          className="mt-6"
          min={MIN}
          max={MAX}
          step={1_000}
          value={[value]}
          onValueChange={([v]) => setValue(v)}
          aria-label="Project value in rupees"
        />
        <div className="mt-2 flex justify-between text-xs text-muted-foreground tabular">
          <span>{formatInrShort(MIN * 100)}</span>
          <span>{formatInrShort(MAX * 100)}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setValue(p)}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                value === p ? 'border-primary bg-accent text-accent-foreground' : 'hover:border-primary/40',
              )}
            >
              {formatInrShort(p * 100)}
            </button>
          ))}
        </div>

        <p className="mt-8 text-sm font-semibold text-muted-foreground" id="calc-split">
          Split into milestones
        </p>
        <div className="mt-2 inline-grid grid-cols-3 gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-labelledby="calc-split">
          {[2, 3, 4].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={parts === n}
              onClick={() => setParts(n)}
              className={cn(
                'relative rounded-lg px-5 py-2 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                parts === n ? 'text-accent-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {parts === n && <motion.span layoutId="calc-split" transition={GLIDE} className="absolute inset-0 rounded-lg bg-white shadow-sm" />}
              <span className="relative">{n}</span>
            </button>
          ))}
        </div>

        <dl className="mt-8 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-muted/70 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="size-3.5" aria-hidden /> Review window</dt>
            <dd className="mt-1 font-semibold">72 hours</dd>
          </div>
          <div className="rounded-xl bg-muted/70 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" aria-hidden /> Reclaim after</dt>
            <dd className="mt-1 font-semibold">Due + 48 h</dd>
          </div>
          <div className="rounded-xl bg-muted/70 p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><BadgePercent className="size-3.5" aria-hidden /> Commission</dt>
            <dd className="mt-1 font-semibold text-emerald-700">₹0</dd>
          </div>
        </dl>
      </div>

      <div className="border-t bg-alabaster-2/50 p-6 sm:p-8 lg:border-t-0 lg:border-l">
        <p className="text-sm font-semibold text-muted-foreground">What gets locked, and when</p>
        <p className="mt-1 text-xs text-muted-foreground">Each one releases by itself 72 hours after delivery if the client says nothing.</p>
        <ol className="mt-4 space-y-2.5">
          {amounts.map((paise, i) => (
            <motion.li
              key={`${parts}-${i}`}
              layout
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className="flex items-center gap-3 rounded-xl border bg-white px-3.5 py-3"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                <Lock className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">Milestone {i + 1}</span>
                <span className="block text-xs text-muted-foreground">
                  {i === 0 ? 'Locked before work starts' : `Locked before milestone ${i + 1} starts`}
                </span>
              </span>
              <AnimatedInr paise={paise} short className="tabular font-heading font-medium" />
            </motion.li>
          ))}
        </ol>

        <div className="mt-5 space-y-2 rounded-xl border border-dashed bg-white p-4 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">Client pays</span><AnimatedInr paise={totalPaise} className="tabular font-semibold" /></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Platform fee</span><span className="tabular font-semibold">₹0.00</span></div>
          <div className="flex justify-between border-t pt-2"><span className="font-semibold">Freelancer receives</span><AnimatedInr paise={totalPaise} className="tabular font-heading font-medium text-emerald-700" /></div>
          <p className="pt-1 text-xs text-muted-foreground">100% of every milestone. Payments are simulated.</p>
        </div>
      </div>
    </div>
  )
}
