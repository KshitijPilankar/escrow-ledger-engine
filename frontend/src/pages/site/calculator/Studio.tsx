import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from 'cn'
import { wasSignedIn } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { Arrow, BUTTON, FOCUS, Heading, Section } from '../how-it-works/kit'
import { Reveal } from '../parts'
import { AllocationBar, SEGMENTS } from './AllocationBar'
import { AmountField, Range, Rupees, Segmented } from './controls'
import { COUNTS, MAX_TOTAL, MIN_TOTAL, PHASES, PRESETS, WEEKS, amountsOf, datesOf, day, percent, rebalance, rupees, sharesOf, type Count, type Mode, type Plan } from './plan'

const CARD = 'min-w-0 rounded-2xl border border-white/[0.08] bg-[#101015] p-5 sm:p-6'
const PRESET_TEXT: Record<(typeof PRESETS)[number], string> = { 30_000: '₹30K', 120_000: '₹1.2L', 350_000: '₹3.5L' }
const COUNT_OPTIONS = COUNTS.map((n) => ({ value: n, text: `${n}` }))
const WEEK_OPTIONS = WEEKS.map((n) => ({ value: n, text: `${n}w`, name: n === 1 ? '1 week' : `${n} weeks` }))
/** Fewer rows stand taller, so two milestones fill the schedule as well as five do. */
const ROW_PAD: Record<Count, string> = { 2: 'py-6', 3: 'py-5', 4: 'py-4', 5: 'py-3.5' }
const MODES: readonly { value: Mode; text: string }[] = [
  { value: 'equal', text: 'Equal split' },
  { value: 'custom', text: 'Custom weights' },
]

type Change = (patch: Partial<Plan>) => void

/** The group inside carries its own accessible name, so the visible label is hidden from screen readers. */
function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p aria-hidden className="mb-2 text-sm text-zinc-400">
        {label}
      </p>
      {children}
    </div>
  )
}

function Controls({ plan, onPlan }: { plan: Plan; onPlan: Change }) {
  const shares = sharesOf(plan)
  /** The weights when this drag began. Rescaling from them, not from the last step, lets a drag out and back undo itself. */
  const before = useRef(shares)

  return (
    <div className={cn(CARD, 'lg:col-span-5')} data-controls>
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor="project-total" className="text-sm text-zinc-400">
          Project total
        </label>
        <div role="group" aria-label="Common totals" className="flex gap-4 sm:gap-5">
          {PRESETS.map((preset) => {
            const on = plan.total === preset
            return (
              <button
                key={preset}
                type="button"
                aria-pressed={on}
                onClick={() => onPlan({ total: preset })}
                className={cn(
                  'relative rounded-sm text-sm font-medium tabular-nums underline-offset-[6px] transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-3',
                  FOCUS,
                  on ? 'text-white underline decoration-indigo-400' : 'text-zinc-400 hover:text-zinc-200',
                )}
              >
                {PRESET_TEXT[preset]}
              </button>
            )
          })}
        </div>
      </div>
      <div className="mt-4">
        <AmountField id="project-total" value={plan.total} onChange={(total) => onPlan({ total })} />
      </div>
      <div className="mt-2">
        <Range label="Project total" valueText={rupees(plan.total)} min={MIN_TOTAL} max={MAX_TOTAL} step={1_000} value={plan.total} onChange={(total) => onPlan({ total })} />
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <Labelled label="Milestones">
          <Segmented label="Number of milestones" options={COUNT_OPTIONS} value={plan.count} onChange={(count) => onPlan({ count })} />
        </Labelled>
        <Labelled label="One due every">
          <Segmented label="Weeks between milestones" options={WEEK_OPTIONS} value={plan.weeks} onChange={(weeks) => onPlan({ weeks })} />
        </Labelled>
      </div>

      <Segmented label="How to split the total" options={MODES} value={plan.mode} onChange={(mode) => onPlan({ mode })} className="mt-5" />
      {/* Equal shares have nothing to set, and the schedule already lists them. */}
      {plan.mode === 'custom' && (
        <ul className="mt-4 space-y-1.5">
          {shares.map((share, i) => {
            const text = percent(share)
            return (
              <li key={PHASES[i]} data-weight={i}>
                <div className="flex items-baseline justify-between text-sm leading-5">
                  <span className="text-zinc-200">
                    {i + 1}. {PHASES[i]}
                  </span>
                  <span className="text-zinc-400 tabular-nums">{text}</span>
                </div>
                <Range
                  label={`${PHASES[i]}, share of the total`}
                  valueText={text}
                  min={0}
                  max={100}
                  step={1}
                  value={share}
                  onChangeStart={() => {
                    before.current = shares
                  }}
                  onChange={(wanted) => onPlan({ weights: { ...plan.weights, [plan.count]: rebalance(before.current, i, wanted) } })}
                />
              </li>
            )
          })}
        </ul>
      )}

      <p className="mt-5 border-t border-white/[0.07] pt-4 text-xs leading-5 text-zinc-400 tabular-nums">72h auto-release · 48h reclaim grace · ₹0&nbsp;commission</p>
    </div>
  )
}

function Schedule({ plan, start }: { plan: Plan; start: Date }) {
  const { user, status } = useSession()
  const signedIn = user !== null || (status === 'loading' && wasSignedIn())
  const [active, setActive] = useState<number | null>(null)
  const amounts = amountsOf(plan)
  const shares = sharesOf(plan)
  const dates = datesOf(plan, start)
  // Sign-up returns to `from`, so the plan is still in the address when the contracts page opens.
  const contract = `/contracts?total=${plan.total}&milestones=${amounts.join(',')}&weeks=${plan.weeks}`

  return (
    <div className={cn(CARD, 'lg:col-span-7')} data-schedule>
      <AllocationBar amounts={amounts} total={plan.total} active={active} onActive={setActive} className="h-12 rounded-xl" />

      <ol aria-label="Milestone schedule" onPointerLeave={() => setActive(null)} className="mt-4 divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.07] bg-[#0D0D13]">
        {amounts.map((amount, i) => (
          <li
            key={PHASES[i]}
            data-row={i}
            data-active={active === i || undefined}
            onPointerEnter={() => setActive(i)}
            className={cn('flex items-center gap-2.5 px-3.5 transition-colors duration-150 sm:gap-4 sm:px-4', ROW_PAD[plan.count], active === i && 'bg-white/[0.05]')}
          >
            <span className="w-3 shrink-0 text-sm text-zinc-400 tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm leading-5 font-medium text-white">
                <span aria-hidden className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: SEGMENTS[i].fill }} />
                {PHASES[i]}
              </span>
              <span className="mt-0.5 block text-xs leading-5 text-zinc-400 tabular-nums">
                <span className="whitespace-nowrap">Lock by {day(dates[i].lock)} ·</span> <span className="whitespace-nowrap">Due {day(dates[i].due)}</span>
              </span>
            </span>
            {/* Side by side from tablets up; on phones the share sits under the amount. */}
            <span className="flex shrink-0 flex-col-reverse items-end sm:flex-row sm:items-baseline">
              <span className="text-xs leading-5 text-zinc-400 tabular-nums sm:text-sm">{percent(shares[i])}</span>
              <Rupees value={amount} className="text-right text-[15px] leading-5 font-medium text-white sm:min-w-28" />
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-5">
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-[1fr_auto_1fr] sm:gap-x-8">
          <div>
            <dt className="text-zinc-400">Client locks total</dt>
            <dd className="mt-1 text-lg leading-6 font-semibold text-white">
              <Rupees value={plan.total} />
            </dd>
          </div>
          <div className="text-right sm:text-left">
            <dt className="text-zinc-400">Platform fee</dt>
            <dd className="mt-1 text-lg leading-6 font-semibold text-white tabular-nums">₹0</dd>
          </div>
          <div className="col-span-2 border-t border-white/[0.07] pt-4 sm:col-span-1 sm:border-t-0 sm:pt-0 sm:text-right">
            <dt className="text-zinc-400">Freelancer receives</dt>
            <dd className="mt-1 text-lg leading-6 font-semibold text-emerald-400">
              <Rupees value={plan.total} /> <span className="text-sm font-medium">100%</span>
            </dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-col gap-x-4 gap-y-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center">
          <Link to={signedIn ? contract : '/register'} state={signedIn ? undefined : { from: contract }} className={cn(BUTTON, 'bg-indigo-500 text-white hover:bg-indigo-600')}>
            Start a contract with this plan <Arrow />
          </Link>
          <p className="text-xs leading-5 text-zinc-400">Payments in this demo are simulated.</p>
        </div>
      </div>
    </div>
  )
}

/** The one planner: the controls on the left, what they produce on the right. */
export function Studio({ plan, start, onPlan }: { plan: Plan; start: Date; onPlan: Change }) {
  return (
    <Section id="planner">
      <Heading title="Shape the project into milestones that match the work." />
      <Reveal i={1} className="mt-10 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-12">
        <Controls plan={plan} onPlan={onPlan} />
        <Schedule plan={plan} start={start} />
      </Reveal>
    </Section>
  )
}
