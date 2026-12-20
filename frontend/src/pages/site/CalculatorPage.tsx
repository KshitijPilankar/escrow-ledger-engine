import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import { cn } from 'cn'
import { VernierScaleCanvas } from '@/components/VernierScaleCanvas'
import { Film } from './calculator/Film'
import { HeroSummary } from './calculator/HeroSummary'
import { LiveDrag } from './calculator/live'
import { FIRST_PLAN, type Plan } from './calculator/plan'
import { Savings } from './calculator/Savings'
import { Studio } from './calculator/Studio'
import { BUTTON, COLUMN } from './how-it-works/kit'
import { Reveal } from './parts'
import { scrollOnClick } from './site-config'

// Same ground as How it works: #0B0B0F throughout, #101015 cards with hairline borders, sections split by hairlines.

function Hero({ start, onPick }: { start: Date; onPick: (plan: Plan) => void }) {
  return (
    <section data-nav-theme="dark" className="relative isolate overflow-hidden">
      <VernierScaleCanvas className="-z-10" />
      <div className={cn(COLUMN, 'grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-28 pb-16 sm:pt-36 lg:min-h-[min(100svh,860px)] lg:grid-cols-12 lg:gap-10 lg:pt-24 lg:pb-12')}>
        <div className="lg:col-span-5">
          <Reveal now>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-white sm:text-5xl">See exactly what gets locked, and when.</h1>
          </Reveal>
          <Reveal now i={1}>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-pretty text-zinc-400">Size a project, split it into funded milestones, and see what the freelancer keeps—down to the rupee.</p>
          </Reveal>
          <Reveal now i={2}>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href="#planner" onClick={scrollOnClick('planner')} className={cn(BUTTON, 'bg-indigo-500 text-white hover:bg-indigo-600')}>
                Plan your milestones
                <ArrowDown className="size-4 transition-[translate] duration-200 group-hover:translate-y-0.5" aria-hidden />
              </a>
              <Link to="/how-it-works#simulator" className={cn(BUTTON, 'border border-white/[0.1] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]')}>
                Try live demo
              </Link>
            </div>
          </Reveal>
        </div>
        <Reveal now i={2} className="lg:col-span-7 lg:pl-6">
          <HeroSummary start={start} onPick={onPick} />
        </Reveal>
      </div>
    </section>
  )
}

export default function CalculatorPage() {
  const [plan, setPlan] = useState(FIRST_PLAN)
  const [start] = useState(() => new Date())
  const [live, setLive] = useState(false)
  const drag = useMemo(() => ({ live, setLive }), [live])
  const change = (patch: Partial<Plan>) => setPlan((p) => ({ ...p, ...patch }))
  return (
    <MotionConfig reducedMotion="user">
      <div className="dark bg-[#0B0B0F] text-zinc-100 [color-scheme:dark]">
        {/* A picked example replaces the split. The weights of the other counts stay as the visitor left them. */}
        <Hero start={start} onPick={({ total, count, mode, weights }) => setPlan((p) => ({ ...p, total, count, mode, weights: { ...p.weights, [count]: weights[count] } }))} />
        <Film />
        <LiveDrag value={drag}>
          <Studio plan={plan} start={start} onPlan={change} />
          <Savings total={plan.total} />
        </LiveDrag>
      </div>
    </MotionConfig>
  )
}
