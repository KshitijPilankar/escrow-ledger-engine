import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, type MotionValue } from 'framer-motion'
import { Briefcase, Check, Pause, Play, UserRound, Vault } from 'lucide-react'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { GLIDE } from '@/lib/motion'
import { useOnStage } from '@/lib/use-on-stage'
import { EASE_OUT } from '../site-config'
import { BEAM, BeamPulse, FOCUS } from './kit'

type Tone = 'zinc' | 'indigo' | 'amber' | 'emerald'
type Place = 'client' | 'escrow' | 'freelancer'

/** Where the ₹45,000 is. `from` is set when this step is the one that moved it. */
interface Money {
  at: Place
  from?: Place
  state: string
  tone: Tone
}

interface Step {
  title: string
  who: string
  /** Two lines at most beside the tracker on a laptop. */
  body: string
  money: Money
  /** The other way this step can end. Only a ruling has one. */
  or?: Money
}

const WITH_CLIENT: Money = { at: 'client', state: 'Not locked', tone: 'zinc' }
const HELD: Money = { at: 'escrow', state: 'Held', tone: 'indigo' }
const LOCKED: Money = { ...HELD, from: 'client' }
const FROZEN: Money = { at: 'escrow', state: 'Frozen', tone: 'amber' }
const PAID: Money = { at: 'freelancer', from: 'escrow', state: 'Paid', tone: 'emerald' }
const RETURNED: Money = { at: 'client', from: 'escrow', state: 'Returned', tone: 'emerald' }

/** Every sentence states a rule the server enforces (EscrowService, DisputeService). Change them together. */
const SCENARIOS: readonly { key: string; label: string; steps: readonly Step[] }[] = [
  {
    key: 'delivery',
    label: 'Smooth delivery',
    steps: [
      { title: 'Created', who: 'Client', body: 'The client sets an amount and a due date. No money has moved, so neither side is at risk.', money: WITH_CLIENT },
      { title: 'Funds locked', who: 'Client', body: 'The client locks ₹45,000 in escrow. The freelancer sees it is there before starting work.', money: LOCKED },
      { title: 'Work delivered', who: 'Freelancer', body: 'The work is uploaded, time-stamped and sealed. The client has 72 hours to approve, ask for changes or dispute.', money: HELD },
      { title: 'Paid to freelancer', who: 'Escrow', body: 'The client approves and escrow pays out in full. If the client stays silent for 72 hours, it pays out anyway.', money: PAID },
    ],
  },
  {
    key: 'cancelled',
    label: 'Cancelled early',
    steps: [
      { title: 'Created', who: 'Client', body: 'The amount and due date are set, but the money is still with the client. Work starts only once it is locked.', money: WITH_CLIENT },
      { title: 'Cancelled at ₹0 cost', who: 'Client', body: 'The client cancels before locking any money. There is no fee and nothing to refund.', money: WITH_CLIENT },
    ],
  },
  {
    key: 'deadline',
    label: 'Missed deadline',
    steps: [
      { title: 'Funds locked', who: 'Client', body: 'The client locks ₹45,000 against a due date. It waits in escrow while the freelancer works.', money: LOCKED },
      { title: '48h grace ends', who: 'Escrow', body: 'The due date passed, then 48 more hours, with nothing delivered. The client may now take the money back.', money: HELD },
      { title: 'Refunded to client', who: 'Client', body: 'The client reclaims the full ₹45,000, no dispute needed. The milestone is closed for good.', money: RETURNED },
    ],
  },
  {
    key: 'dispute',
    label: 'Dispute raised',
    steps: [
      { title: 'Locked or delivered', who: 'Escrow', body: 'A dispute can start while the money is locked, or during the 72-hour review after delivery.', money: HELD },
      { title: 'Dispute opened', who: 'Client or freelancer', body: 'Either side gives a reason and the ₹45,000 freezes at once. Neither side can release it or take it back.', money: FROZEN },
      { title: 'Neutral review', who: 'Arbitrator', body: 'A neutral arbitrator reads the reason and checks any delivered file. The money stays frozen meanwhile.', money: FROZEN },
      { title: 'Released or refunded', who: 'Arbitrator', body: 'The arbitrator sends the full ₹45,000 one way: to the freelancer, or back to the client. The ruling is final.', money: PAID, or: RETURNED },
    ],
  },
]

/** The walkthrough in playing order: all thirteen steps, one after the other. */
const STOPS = SCENARIOS.flatMap((s, scenario) => s.steps.map((_, step) => ({ scenario, step })))
const firstStop = (scenario: number) => STOPS.findIndex((x) => x.scenario === scenario)
/** How long each step stays, in ms. */
const HOLD = 5000

const COLOR: Record<Tone, string> = { zinc: '#D4D4D8', indigo: BEAM.indigo, amber: BEAM.amber, emerald: BEAM.emerald }
const TEXT: Record<Tone, string> = { zinc: 'text-zinc-300', indigo: 'text-indigo-300', amber: 'text-amber-300', emerald: 'text-emerald-300' }
const CIRCLE: Record<Tone, string> = {
  zinc: 'border-white/[0.2] bg-white/[0.08] text-zinc-100',
  indigo: 'border-indigo-400/40 bg-indigo-400/[0.12] text-indigo-300',
  amber: 'border-amber-400/40 bg-amber-400/[0.12] text-amber-300',
  emerald: 'border-emerald-400/40 bg-emerald-400/[0.12] text-emerald-300',
}
const HOLDER: Record<Tone, string> = {
  zinc: 'border-white/[0.24] bg-[#17171E]',
  indigo: 'border-indigo-400/50 bg-[#15161F]',
  amber: 'border-amber-400/50 bg-[#1A1710]',
  emerald: 'border-emerald-400/50 bg-[#101A18]',
}
const FILL: Record<Tone, string> = { zinc: 'bg-indigo-400', indigo: 'bg-indigo-400', amber: 'bg-amber-400', emerald: 'bg-emerald-400' }

/* ------------------------------------------------------------ beams */

/** A straight hairline through its box, along the longer side. The box is 2px across, so centring it lands on whole pixels. With a `color` it draws itself in, and `pulse` sends a light along it. */
function Beam({ color, pulse, reverse = false, className }: { color?: string; pulse: boolean; reverse?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const [[w, h], setSize] = useState([0, 0])

  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const measure = () => setSize([el.offsetWidth, el.offsetHeight])
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const length = Math.max(w, h)
  const [x, y] = [Math.floor(w / 2) + 0.5, Math.floor(h / 2) + 0.5]
  const ends = h > w ? [`${x},0`, `${x},${h}`] : [`0,${y}`, `${w},${y}`]
  const d = `M${ends[reverse ? 1 : 0]}L${ends[reverse ? 0 : 1]}`
  return (
    <div ref={host} aria-hidden className={className}>
      {length > 0 && (
        <svg className="pointer-events-none block size-full overflow-visible" fill="none">
          <path d={d} stroke="#fff" strokeOpacity={0.16} />
          {color && (
            <g key={`${color}${reverse}`} data-lit>
              <motion.path
                d={d}
                stroke={color}
                strokeOpacity={0.6}
                initial={{ pathLength: reduce ? 1 : 0 }}
                animate={{ pathLength: 1 }}
                transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE_OUT }}
              />
              {pulse && <BeamPulse d={d} length={length} color={color} seconds={1.6} delay={0.3} />}
            </g>
          )}
        </svg>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ steps */

/** Steps share the row equally (the column, on phones), so two, three or four of them always fill the same space. */
function Track({ scenario, sel, running, progress, onSelect }: { scenario: (typeof SCENARIOS)[number]; sel: number; running: boolean; progress: MotionValue<number>; onSelect: (i: number) => void }) {
  return (
    <motion.div
      key={scenario.key}
      role="group"
      aria-label={`${scenario.label}, step by step`}
      data-track
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      className="mt-4 flex h-60 flex-col md:h-[72px] md:flex-row"
    >
      {scenario.steps.map((s, i) => [
        i > 0 && <Beam key={`beam-${i}`} color={i <= sel ? COLOR[s.money.tone] : undefined} pulse={running && i === sel} className="ml-7 h-4 w-0.5 shrink-0 md:ml-0 md:h-0.5 md:w-8 md:self-center lg:w-10" />,
        <button
          key={s.title}
          type="button"
          data-step
          onClick={() => onSelect(i)}
          aria-current={sel === i ? 'step' : undefined}
          className={cn(
            'relative flex min-h-0 min-w-0 flex-1 items-center gap-3 rounded-xl border px-3.5 text-left transition-colors duration-150 lg:px-4',
            FOCUS,
            sel === i ? 'border-white/[0.2] bg-[#1A1A22]' : 'border-white/[0.08] bg-[#101015] hover:border-white/[0.16] hover:bg-[#14141A]',
          )}
        >
          <span className={cn('grid size-7 shrink-0 place-items-center rounded-full border text-[13px] font-medium tabular-nums transition-colors duration-150', i <= sel ? CIRCLE[s.money.tone] : 'border-white/[0.12] text-zinc-400')}>
            {i < sel ? <Check className="size-3.5" strokeWidth={2.25} aria-label="Done" /> : i + 1}
          </span>
          <span className={cn('min-w-0 text-sm leading-5 font-medium transition-colors duration-150 lg:text-[15px]', sel === i ? 'text-white' : 'text-zinc-300')}>{s.title}</span>
          {/* Starts and ends inside the rounded corners, so the first and last moments show too. */}
          {sel === i && <motion.span aria-hidden data-progress style={{ scaleX: progress }} className={cn('absolute inset-x-4 -bottom-px h-0.5 origin-left', FILL[s.money.tone])} />}
        </button>,
      ])}
    </motion.div>
  )
}

/* ------------------------------------------------------------ money */

const PLACES = [
  { key: 'client', label: 'Client', icon: Briefcase },
  { key: 'escrow', label: 'Escrow vault', icon: Vault },
  { key: 'freelancer', label: 'Freelancer', icon: UserRound },
] as const

const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

/** Counts from the last figure to the next. It writes to the node, so counting never renders React. */
function Amount({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)
  const reduce = useReducedMotion()
  useEffect(() => {
    const show = (n: number) => {
      shown.current = n
      if (el.current) el.current.textContent = rupees(n)
    }
    // Also the first paint, when there is nothing to count.
    show(reduce ? value : shown.current)
    if (reduce) return
    const run = animate(shown.current, value, { duration: 0.32, ease: 'easeOut', onUpdate: show })
    return () => run.stop()
  }, [value, reduce])
  return <span ref={el} className={className} />
}

/** Three places the money can be. The one that holds it is lit, and a beam runs only on the step that moves it. */
function MoneyTracker({ money, running }: { money: Money; running: boolean }) {
  const index = (p?: Place) => PLACES.findIndex((x) => x.key === p)
  const [at, from] = [index(money.at), index(money.from)]
  return (
    <div aria-hidden className="grid grid-cols-[minmax(0,1fr)_1.25rem_minmax(0,1fr)_1.25rem_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_2.5rem_minmax(0,1fr)_2.5rem_minmax(0,1fr)]">
      {PLACES.map(({ key, label, icon: Icon }, i) => {
        const on = i === at
        // The gap on this node's left is crossed when the money went between this node and the one before it.
        const crossed = from >= 0 && Math.max(at, from) === i && i > 0
        return [
          i > 0 && <Beam key={`gap-${key}`} color={crossed ? COLOR[money.tone] : undefined} reverse={crossed && at < from} pulse={running} className="h-0.5 self-center" />,
          <div
            key={key}
            data-place={key}
            data-holds={on || undefined}
            className={cn('flex min-w-0 flex-col items-center rounded-xl border px-1 py-3.5 text-center transition-colors duration-150', on ? HOLDER[money.tone] : 'border-white/[0.08]')}
          >
            <Icon className={cn('size-5 transition-colors duration-150', on ? TEXT[money.tone] : 'text-zinc-500')} strokeWidth={1.7} />
            <span className={cn('mt-2 text-xs leading-4 font-medium transition-colors duration-150', on ? 'text-zinc-200' : 'text-zinc-400')}>{label}</span>
            <Amount value={on ? 45000 : 0} className={cn('mt-1 h-6 text-base leading-6 font-semibold tabular-nums transition-colors duration-150', on ? 'text-white' : 'text-zinc-400')} />
            {/* Kept in the empty places too, so all three stay the same height. */}
            <span className={cn('mt-0.5 flex items-center gap-1.5 text-xs leading-5 font-medium whitespace-nowrap', TEXT[money.tone], !on && 'invisible')}>
              <span className="size-1.5 rounded-full bg-current" />
              {money.state}
            </span>
          </div>,
        ]
      })}
    </div>
  )
}

/* ------------------------------------------------------------ explorer */

const RULINGS = ['Released', 'Refunded'] as const

/** All four ways a milestone can go. It walks through them by itself, and waits while somebody reads or takes over. */
export function ScenarioExplorer() {
  const body = useRef<HTMLDivElement>(null)
  const onStage = useOnStage(body)
  const reduce = useReducedMotion()
  const id = useId()
  const [stop, setStop] = useState(0)
  const [refunded, setRefunded] = useState(false)
  // What the visitor chose with the button. Hovering and scrolling away hold the clock without changing this.
  const [playing, setPlaying] = useState(!reduce)
  const [hovering, setHovering] = useState(false)
  const elapsed = useRef(0)
  // A motion value, so the line moves every frame without rendering the explorer.
  const progress = useMotionValue(0)

  const { scenario: active, step: sel } = STOPS[stop]
  const scenario = SCENARIOS[active]
  const step = scenario.steps[sel]
  const money = refunded && step.or ? step.or : step.money

  // `elapsed` outlives the effect, so a pause resumes at the exact millisecond it stopped.
  useEffect(() => {
    if (!playing || hovering || !onStage) return
    let id = 0
    let last = performance.now()
    const tick = (now: number) => {
      // The first frame can carry a timestamp from just before `last`.
      elapsed.current += Math.max(0, now - last)
      last = now
      if (elapsed.current >= HOLD) {
        elapsed.current = 0
        setStop((n) => (n + 1) % STOPS.length)
        setRefunded(false)
      }
      progress.set(elapsed.current / HOLD)
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, hovering, onStage, progress])

  /** Every choice gives the step its full five seconds again. */
  const go = (next: number, refund = false) => {
    elapsed.current = 0
    progress.set(0)
    setStop(next)
    setRefunded(refund)
  }

  // Mouse only: a tap also fires an enter, and no leave would ever follow it.
  const hover = (on: boolean) => (e: PointerEvent) => {
    if (e.pointerType === 'mouse') setHovering(on)
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const last = SCENARIOS.length - 1
    const next = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    go(firstStop(next))
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  const label = playing ? 'Auto-playing' : 'Paused'
  return (
    <div id="lifecycle" className="scroll-mt-24">
      {/* Outside the hover area, so pressing Play shows it playing straight away. On phones the subtitle takes its own row. */}
      <div className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-4">
        <h3 className="text-xl font-semibold tracking-tight text-balance text-white sm:text-2xl">Every scenario, step by step</h3>
        <p className="col-span-2 row-start-2 mt-1 text-sm text-pretty text-zinc-400 sm:col-span-1">Watch how funds move in each case, or click any step to inspect.</p>
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          aria-label={`${label}. ${playing ? 'Pause' : 'Play'} the walkthrough`}
          className={cn('relative flex h-9 items-center gap-2 rounded-full border border-white/[0.1] bg-[#14141D] px-3 text-xs font-medium text-zinc-300 transition-colors duration-150 after:absolute after:-inset-1 hover:text-white sm:row-span-2 sm:row-start-1 sm:col-start-2', FOCUS)}
        >
          {playing ? <Pause className="size-3 fill-current" strokeWidth={0} aria-hidden /> : <Play className="size-3 fill-current" strokeWidth={0} aria-hidden />}
          {/* As wide as the longer label, so the button never changes size. */}
          <span className="min-w-[4.5rem] text-left whitespace-nowrap">{label}</span>
        </button>
      </div>

      <div ref={body} data-explorer onPointerEnter={hover(true)} onPointerLeave={hover(false)}>
        {/* `isolate` and no z-index on the buttons: the pill (z-0) stays behind all four labels (z-10) while it slides. */}
        <div role="tablist" aria-label="Scenarios" onKeyDown={onKeyDown} className="relative isolate grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#101015] p-1 md:grid-cols-4">
          {SCENARIOS.map((s, i) => {
            const on = active === i
            return (
              <button
                key={s.key}
                type="button"
                role="tab"
                id={`${id}-tab-${i}`}
                aria-selected={on}
                aria-controls={`${id}-panel`}
                tabIndex={on ? 0 : -1}
                onClick={() => go(firstStop(i))}
                className={cn('relative flex h-11 items-center justify-center rounded-lg px-2 text-sm font-medium whitespace-nowrap transition-colors duration-150 sm:h-10', FOCUS, on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
              >
                {on && <motion.span layoutId={`${id}-pill`} transition={GLIDE} className="absolute inset-0 z-0 border border-white/[0.1] bg-[#24242E]" style={{ borderRadius: 8 }} aria-hidden />}
                <span className="relative z-10">
                  {s.label}
                  <span aria-hidden className={cn('absolute top-1/2 -right-3.5 size-1.5 -translate-y-1/2 rounded-full bg-indigo-400 transition-opacity duration-150', on && playing ? 'opacity-100' : 'opacity-0')} />
                </span>
              </button>
            )
          })}
        </div>

        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${active}`}>
          <Track scenario={scenario} sel={sel} running={onStage} progress={progress} onSelect={(i) => go(firstStop(active) + i)} />

          <div
            onPointerMove={trackPointer}
            data-panel
            className="group/spot relative mt-4 grid min-h-[176px] grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-5 rounded-2xl border border-white/[0.08] bg-[#101015] p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center"
          >
            <Spotlight />
            {/* Every step of every scenario shares one grid cell, so the card is always as tall as its longest text. The old
                text goes at once and the new one fades in, so two never show through each other. */}
            <div className="relative grid grid-cols-[minmax(0,1fr)]">
              {SCENARIOS.flatMap((s) =>
                s.steps.map((x) => (
                  <div key={`${s.key}-${x.title}`} data-step-text className={cn('[grid-area:1/1]', x === step ? 'visible opacity-100 transition-opacity duration-[180ms]' : 'invisible opacity-0')}>
                    <p className="flex flex-wrap items-baseline gap-x-2">
                      <span className="text-lg leading-7 font-semibold text-white">{x.title}</span>
                      <span className="text-xs font-medium text-zinc-400">· {x.who}</span>
                    </p>
                    <p className="mt-2 text-[15px] leading-relaxed text-pretty text-zinc-300">{x.body}</p>
                  </div>
                )),
              )}
            </div>

            <div className="relative border-t border-white/[0.07] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
              <div className="mb-3 flex h-5 items-center justify-between gap-3 text-[13px] leading-5">
                <p className="text-zinc-400">Where the money is</p>
                {step.or && (
                  <div role="group" aria-label="The arbitrator’s ruling" className="flex gap-4">
                    {RULINGS.map((name, i) => {
                      const on = refunded === (i === 1)
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={on}
                          onClick={() => go(stop, i === 1)}
                          className={cn('relative rounded-sm font-medium underline-offset-[6px] transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-3', FOCUS, on ? 'text-white underline decoration-emerald-400' : 'text-zinc-400 hover:text-zinc-200')}
                        >
                          {name}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
              <MoneyTracker money={money} running={onStage} />
            </div>
          </div>
          {/* Read out on a visitor's own choice, not every five seconds. */}
          <p className="sr-only" aria-live={playing ? 'off' : 'polite'}>
            {step.title}. {step.body} The ₹45,000 is with the {money.at === 'escrow' ? 'escrow vault' : money.at}: {money.state.toLowerCase()}.
          </p>
        </div>
      </div>
    </div>
  )
}
