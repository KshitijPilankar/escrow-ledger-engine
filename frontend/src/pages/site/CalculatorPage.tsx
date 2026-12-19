import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { CalendarDays, Minus, Plus } from 'lucide-react'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Slider } from '@/components/ui/slider'
import { formatInr } from '@/lib/api'
import { EscrowCalculator } from './Calculator'
import { DarkBand, LightBand, PageHero, Reveal, SectionHead } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

const PHASES = ['Discovery', 'Design', 'Build', 'Review & polish', 'Launch', 'Handover']
const DEFAULT_WEIGHTS = [15, 30, 35, 20, 10, 10]

/**
 * Split total paise by weights using the largest-remainder method on whole rupees, so the parts are
 * round numbers and always add up to exactly the total.
 */
function splitByWeights(totalPaise: number, weights: number[]): number[] {
  const rupees = Math.floor(totalPaise / 100)
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((w) => (rupees * w) / sum)
  const base = raw.map(Math.floor)
  let left = rupees - base.reduce((a, b) => a + b, 0)
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0])
  for (const [, i] of order) {
    if (left <= 0) break
    base[i] += 1
    left -= 1
  }
  const out = base.map((r) => r * 100)
  out[out.length - 1] += totalPaise - rupees * 100
  return out
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

function Planner({ totalPaise }: { totalPaise: number }) {
  const [count, setCount] = useState(4)
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS)
  const [cadence, setCadence] = useState(2)
  const active = useMemo(() => weights.slice(0, count), [weights, count])
  const amounts = useMemo(() => splitByWeights(totalPaise, active), [totalPaise, active])
  const sum = active.reduce((a, b) => a + b, 0) || 1
  const start = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  return (
    <DarkBand id="planner">
      <SectionHead dark eyebrow="Milestone split planner" title="Shape the project into milestones that match the work.">
        Weight each phase and set how far apart the due dates are. Each milestone is locked just before it starts, so the client never has the whole budget tied up at once.
      </SectionHead>

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-8">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-sm text-mist-3">Milestones</p>
              <div className="mt-2 flex items-center gap-2">
                <button type="button" onClick={() => setCount((c) => Math.max(2, c - 1))} disabled={count <= 2} className="grid size-9 place-items-center rounded-full border border-white/15 outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-40" aria-label="Fewer milestones">
                  <Minus className="size-4" aria-hidden />
                </button>
                <span className="w-8 text-center text-2xl font-medium tabular" aria-live="polite">
                  {count}
                </span>
                <button type="button" onClick={() => setCount((c) => Math.min(6, c + 1))} disabled={count >= 6} className="grid size-9 place-items-center rounded-full border border-white/15 outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-40" aria-label="More milestones">
                  <Plus className="size-4" aria-hidden />
                </button>
              </div>
            </div>
            <div className="min-w-52 flex-1">
              <p className="text-sm text-mist-3">Due every {cadence} week{cadence === 1 ? '' : 's'}</p>
              <Slider className="mt-4" min={1} max={4} step={1} value={[cadence]} onValueChange={([v]) => setCadence(v)} aria-label="Weeks between due dates" />
            </div>
          </div>

          <ul className="space-y-5 border-t border-white/10 pt-6">
            {active.map((w, i) => (
              <li key={i}>
                <div className="flex items-baseline justify-between text-[15px]">
                  <span className="text-mist">
                    {i + 1}. {PHASES[i]}
                  </span>
                  <span className="text-mist-3 tabular">{Math.round((w / sum) * 100)}%</span>
                </div>
                <Slider
                  className="mt-3"
                  min={1}
                  max={60}
                  step={1}
                  value={[w]}
                  onValueChange={([v]) => setWeights((ws) => ws.map((x, j) => (j === i ? v : x)))}
                  aria-label={`Weight of ${PHASES[i]}`}
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
          <div className="flex h-3 gap-1 overflow-hidden rounded-full" aria-hidden>
            {amounts.map((a, i) => (
              <motion.span key={i} className="h-full rounded-full" style={{ background: `rgba(139,152,255,${0.35 + (0.6 * (i + 1)) / count})` }} animate={{ width: `${(a / totalPaise) * 100}%` }} transition={{ duration: 0.5, ease: EASE_OUT }} />
            ))}
          </div>
          <ol className="mt-6 divide-y divide-white/8">
            {amounts.map((a, i) => {
              const due = new Date(start)
              due.setDate(due.getDate() + cadence * 7 * (i + 1))
              const lockBy = new Date(start)
              lockBy.setDate(lockBy.getDate() + cadence * 7 * i)
              return (
                <motion.li key={`${count}-${i}`} layout initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04, ease: EASE_OUT }} className="flex items-center gap-4 py-3.5">
                  <span className="grid size-8 place-items-center rounded-full bg-white/8 text-xs tabular">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] text-mist">{PHASES[i]}</span>
                    <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-mist-3">
                      <CalendarDays className="size-3 shrink-0" aria-hidden />
                      <span className="whitespace-nowrap">{i === 0 ? 'Lock now' : `Lock by ${dateFmt.format(lockBy)}`}</span>
                      <span className="whitespace-nowrap"><span className="hidden sm:inline">· </span>due {dateFmt.format(due)}</span>
                    </span>
                  </span>
                  <AnimatedInr paise={a} className="text-[17px] font-medium tabular" />
                </motion.li>
              )
            })}
          </ol>
          <div className="mt-4 flex justify-between border-t border-white/15 pt-4 text-[15px]">
            <span className="text-mist-2">Total, to the paisa</span>
            <span className="font-medium tabular">{formatInr(amounts.reduce((a, b) => a + b, 0))}</span>
          </div>
        </div>
      </div>
    </DarkBand>
  )
}

const FEE_MODELS = [
  { label: 'Milestone Escrow', rate: 0, note: 'No commission on either side' },
  { label: 'Freelance marketplace, low tier', rate: 0.05, note: 'Illustrative 5% service fee' },
  { label: 'Freelance marketplace, standard', rate: 0.1, note: 'Illustrative 10% service fee' },
  { label: 'Freelance marketplace, high tier', rate: 0.2, note: 'Illustrative 20% service fee' },
]

function Savings({ totalPaise }: { totalPaise: number }) {
  const worst = FEE_MODELS[FEE_MODELS.length - 1]
  return (
    <LightBand id="savings">
      <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <div>
          <SectionHead eyebrow="Commission savings" title="What the freelancer keeps.">
            On a {formatInr(totalPaise)} project, here is the take-home under common fee models. The other rates are illustrative, not quotes from any named platform.
          </SectionHead>
          <Reveal className="mt-10 rounded-xl bg-obsidian p-7 text-mist">
            <p className="text-sm text-mist-3">Kept compared with a {Math.round(worst.rate * 100)}% fee</p>
            <AnimatedInr paise={Math.round(totalPaise * worst.rate)} className="mt-2 block text-[2.6rem] leading-none font-medium tracking-[-0.035em] tabular" />
          </Reveal>
        </div>
        <ul className="space-y-6">
          {FEE_MODELS.map((m, i) => {
            const fee = Math.round(totalPaise * m.rate)
            const keep = totalPaise - fee
            return (
              <Reveal key={m.label} i={i}>
                <li>
                  <div className="flex flex-col gap-x-4 gap-y-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                    <span className={cn('text-[16px]', i === 0 ? 'font-medium text-ink' : 'text-ink')}>{m.label}</span>
                    <AnimatedInr paise={keep} className={cn('self-end text-[17px] tabular sm:self-auto', i === 0 ? 'font-medium text-ink' : 'text-ink-2')} />
                  </div>
                  <div className="mt-2.5 flex h-2.5 overflow-hidden rounded-full bg-alabaster-2">
                    <motion.span className={cn('h-full rounded-l-full', i === 0 ? 'bg-primary' : 'bg-ink/70')} animate={{ width: `${(keep / totalPaise) * 100}%` }} transition={{ duration: 0.6, ease: EASE_OUT }} />
                    <motion.span className="h-full bg-rose-400/70" animate={{ width: `${(fee / totalPaise) * 100}%` }} transition={{ duration: 0.6, ease: EASE_OUT }} />
                  </div>
                  <p className="mt-1.5 text-xs text-ink-2">
                    {m.note} · fee {formatInr(fee)}
                  </p>
                </li>
              </Reveal>
            )
          })}
        </ul>
      </div>
    </LightBand>
  )
}

export default function CalculatorPage() {
  const [value, setValue] = useState(120_000)
  const totalPaise = value * 100
  return (
    <>
      <PageHero
        eyebrow="Escrow & milestone planner"
        title="See exactly what gets locked, and when."
        actions={
          <PillLink href="#calculator" size="lg">
            Start planning
          </PillLink>
        }
      >
        Pick a project size, split it into milestones, and compare what the freelancer keeps. Nothing is skimmed on the way through.
      </PageHero>
      <LightBand id="calculator">
        <SectionHead eyebrow="Project value" title="From ₹5,000 to ₹5,00,000." className="mb-12">
          Drag the slider or pick a preset. The split updates to the paisa.
        </SectionHead>
        <Reveal>
          <EscrowCalculator value={value} onValueChange={setValue} />
        </Reveal>
      </LightBand>
      <Planner totalPaise={totalPaise} />
      <Savings totalPaise={totalPaise} />
    </>
  )
}
