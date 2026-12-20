import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { useOnStage } from '@/lib/use-on-stage'
import { FOCUS } from '../how-it-works/kit'
import { AllocationBar } from './AllocationBar'
import { Rupees } from './controls'
import { FIRST_PLAN, SHOWCASE, amountsOf, datesOf, day, feeOn, rupees, type Plan } from './plan'

/** How long each project stays up. */
const HOLD = 4000

const PLANS = SHOWCASE.map(({ total, count }): Plan => ({ ...FIRST_PLAN, total, count, mode: 'custom' }))
const SLOTS = Math.max(...SHOWCASE.map((s) => s.count))

/** Every text in one spot, with only the current one visible, so a change crossfades and the line is never empty. */
function Swap({ texts, index, className }: { texts: readonly string[]; index: number; className?: string }) {
  return (
    <span className={cn('inline-grid', className)}>
      {texts.map((text, i) => (
        <span key={text} aria-hidden={i !== index} className={cn('col-start-1 row-start-1 transition-opacity duration-300', i !== index && 'opacity-0')}>
          {text}
        </span>
      ))}
    </span>
  )
}

/**
 * Three example projects, one after the other, to show how a total splits. It waits while the visitor points at it,
 * cannot see it or prefers less motion. Picking a project stops the cycle and hands that plan to the planner.
 */
export function HeroSummary({ start, onPick }: { start: Date; onPick: (plan: Plan) => void }) {
  const card = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const elapsed = useRef(0)
  const onStage = useOnStage(card)
  const reduce = useReducedMotion()
  const [index, setIndex] = useState(0)
  const [picked, setPicked] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const cycles = !picked && !reduce
  const running = cycles && onStage && !hovered && !focused

  // The line is written straight to the DOM, so only a change of project renders React.
  useEffect(() => {
    if (!running) return
    let id = 0
    let last: number | null = null
    const tick = (now: number) => {
      elapsed.current += now - (last ?? now)
      last = now
      if (elapsed.current >= HOLD) {
        elapsed.current = 0
        setIndex((i) => (i + 1) % PLANS.length)
      } else if (line.current) line.current.style.transform = `scaleX(${elapsed.current / HOLD})`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [running])

  const plan = PLANS[index]
  const amounts = amountsOf(plan)
  const dates = datesOf({ ...plan, count: 5 }, start)

  return (
    <div
      ref={card}
      data-hero-card
      onPointerMove={trackPointer}
      onPointerEnter={(e) => setHovered(e.pointerType === 'mouse')}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => setFocused(e.target.matches(':focus-visible'))}
      onBlur={() => setFocused(false)}
      className="group/spot relative rounded-2xl border border-white/[0.08] bg-[#101015] p-5 sm:p-6"
    >
      <Spotlight />
      <div className="relative">
        <p className="text-sm text-zinc-400">
          <Swap texts={SHOWCASE.map((s) => s.name)} index={index} />
        </p>
        <p className="mt-1.5 text-4xl leading-none font-semibold tracking-tight text-white sm:text-5xl">
          <Rupees value={plan.total} />
        </p>

        <AllocationBar amounts={amounts} total={plan.total} className="mt-6 h-3 rounded-full" />
        {/* Every amount starts under its own segment. There are always four columns: the spare ones close, so the rest glide. */}
        <ol
          className="mt-3 grid transition-[grid-template-columns] duration-500 ease-out motion-reduce:transition-none"
          style={{ gridTemplateColumns: Array.from({ length: SLOTS }, (_, i) => `${amounts[i] ?? 0}fr`).join(' ') }}
        >
          {Array.from({ length: SLOTS }, (_, i) => (
            <li key={i} aria-hidden={i >= plan.count} className={cn('min-w-0 overflow-hidden whitespace-nowrap transition-opacity duration-300', i >= plan.count && 'opacity-0')}>
              <Rupees value={amounts[i] ?? 0} className="block text-[13px] leading-5 font-medium text-zinc-200 sm:text-sm" />
              <span className="hidden text-xs leading-5 text-zinc-400 tabular-nums sm:block">Locks {day(dates[i].lock)}</span>
            </li>
          ))}
        </ol>

        <p className="mt-5 border-t border-white/[0.07] pt-5 text-sm text-zinc-400 tabular-nums">
          <Swap texts={SHOWCASE.map((s) => `${s.count}`)} index={index} /> milestones · 72h review · ₹0 platform fee
        </p>
        <p className="mt-2 flex items-baseline gap-2.5 text-sm">
          <span aria-hidden className="size-1.5 shrink-0 -translate-y-0.5 rounded-full bg-emerald-400" />
          <span className="text-zinc-400">
            <span className="font-medium text-emerald-400">
              Freelancer keeps <Rupees value={feeOn(plan.total, 20)} /> more
            </span>{' '}
            than with a 20% marketplace fee
          </span>
        </p>

        <div role="group" aria-label="Example projects" className="mt-5 -mb-2 grid grid-cols-3 gap-3">
          {SHOWCASE.map((s, i) => {
            const on = i === index
            return (
              <button
                key={s.name}
                type="button"
                aria-pressed={on}
                aria-label={`${s.name}, ${rupees(s.total)}, ${s.count} milestones`}
                onClick={() => {
                  setIndex(i)
                  setPicked(true)
                  onPick(PLANS[i])
                }}
                className={cn(
                  'relative h-11 border-t border-white/[0.1] text-left text-sm font-medium tabular-nums transition-colors duration-150',
                  FOCUS,
                  on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                {rupees(s.total)}
                {on && <span ref={line} aria-hidden data-progress style={{ transform: `scaleX(${cycles ? 0 : 1})` }} className="absolute inset-x-0 -top-px h-0.5 origin-left bg-indigo-400" />}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
