import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { BadgeCheck, Check, Lock, ShieldCheck, Timer } from 'lucide-react'
import { cn } from 'cn'
import { Badge } from '@/components/ui/badge'
import { formatInr } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { LightBand, Reveal } from '../parts'
import { EASE_OUT } from '../site-config'
import { PillLink } from '../SiteLayout'

/** The same milestone seen from both sides of the deal. */
const MILESTONE = { title: 'Homepage design', paise: 3_500_000 }

/* ------------------------------------------------------------ client: milestone control */

const STEPS = ['Locked', 'File reviewed', 'Released'] as const
const STEP_MS = 1300

/** Walks the milestone from locked to released each time the card comes into view, then rests on the last step. */
function MilestoneControl() {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { amount: 0.6 })
  const [step, setStep] = useState(0)
  const at = reduce ? STEPS.length - 1 : step

  useEffect(() => {
    if (!inView) {
      setStep(0)
      return
    }
    const timers = STEPS.slice(1).map((_, i) => window.setTimeout(() => setStep(i + 1), STEP_MS * (i + 1)))
    return () => timers.forEach(window.clearTimeout)
  }, [inView])

  return (
    <div ref={ref} className="rounded-xl border border-ink/8 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-[15px] text-ink">{MILESTONE.title}</p>
        <p className="text-xl font-medium tracking-[-0.02em] text-ink tabular">{formatInr(MILESTONE.paise)}</p>
      </div>

      <ol className="mt-5 grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-x-2">
        {STEPS.map((label, i) => (
          <Fragment key={label}>
            {i > 0 && (
              <li aria-hidden className="h-0.5 overflow-hidden rounded-full bg-ink/10">
                <motion.span className="block h-full origin-left bg-emerald-600" initial={false} animate={{ scaleX: at >= i ? 1 : 0 }} transition={{ duration: at >= i ? 0.5 : 0, ease: EASE_OUT }} />
              </li>
            )}
            <li className="flex items-center gap-2">
              <span className="relative grid size-6 shrink-0 place-items-center rounded-full border border-ink/15 text-[11px] font-medium text-ink-2 tabular">
                <span aria-hidden>{i + 1}</span>
                <motion.span
                  aria-hidden
                  className="absolute -inset-px grid place-items-center rounded-full bg-emerald-600 text-white"
                  initial={false}
                  animate={{ opacity: at >= i ? 1 : 0, scale: at >= i ? 1 : 0.6 }}
                  transition={at >= i ? { type: 'spring', stiffness: 420, damping: 20, delay: i > 0 && !reduce ? 0.3 : 0 } : { duration: 0 }}
                >
                  {i === 0 ? <Lock className="size-3" /> : <Check className="size-3.5" />}
                </motion.span>
              </span>
              <span className="hidden text-[13px] font-medium whitespace-nowrap text-ink @md:inline">{label}</span>
            </li>
          </Fragment>
        ))}
      </ol>
      {/* Phones: the labels sit under the track, where they have room. */}
      <div aria-hidden className="mt-2 flex justify-between text-xs font-medium text-ink @md:hidden">
        {STEPS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <p className="mt-5 flex items-center gap-2 border-t border-ink/10 pt-4 text-[13px] text-ink-2">
        <ShieldCheck className="size-4 shrink-0 text-emerald-700" aria-hidden /> You stay in control until approval
      </p>
    </div>
  )
}

/* ------------------------------------------------------------ freelancer: escrow guarantee */

function EscrowGuarantee() {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.05] p-5">
      <div className="flex items-center justify-between gap-4">
        <p className="text-[15px] text-mist-2">{MILESTONE.title}</p>
        <span className="relative flex size-2.5" aria-hidden>
          <span className="absolute inset-0 rounded-full bg-emerald-400/70 motion-safe:animate-ping motion-safe:[animation-duration:2s]" />
          <span className="relative size-2.5 rounded-full bg-emerald-400" />
        </span>
      </div>
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-mist">
        <span className="text-[1.75rem] leading-tight font-medium tracking-[-0.03em] tabular">{formatInr(MILESTONE.paise)}</span>
        <span className="text-[15px] text-mist-2">locked in escrow</span>
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-white/10 pt-4">
        <Badge className="h-6 gap-1.5 border-white/12 bg-white/10 px-2.5 text-[13px] text-mist">
          <Timer aria-hidden /> 72h auto-release
        </Badge>
        <span className="flex items-center gap-1.5 text-[13px] text-emerald-300">
          <BadgeCheck className="size-4 shrink-0" aria-hidden /> Verified before kickoff
        </span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------ cards */

/** Scroll reveal outside, hover lift inside: each layer moves only its own transform. The hover shadow is pre-painted and fades in. */
function CtaCard({ i, dark = false, eyebrow, title, preview, children }: { i: number; dark?: boolean; eyebrow: string; title: string; preview: ReactNode; children: ReactNode }) {
  return (
    <Reveal i={i} className="group min-w-0">
      <article className="relative h-full transition-transform duration-300 ease-out motion-safe:group-hover:-translate-y-1">
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-300 group-hover:opacity-100',
            dark ? 'shadow-[0_32px_56px_-28px_rgba(23,23,33,0.6)]' : 'shadow-[0_28px_48px_-28px_rgba(42,41,36,0.35)]',
          )}
        />
        <div className={cn('relative flex h-full min-h-[320px] flex-col rounded-xl p-6 sm:p-10', dark ? 'bg-obsidian text-mist' : 'bg-alabaster-2')}>
          <p className={cn('eyebrow', dark ? 'text-mist-3' : 'text-ink-2')}>{eyebrow}</p>
          <h2 className={cn('display mt-4 text-[2rem] sm:text-[2.5rem]', dark ? 'text-mist' : 'text-ink')}>{title}</h2>
          <div className="@container mt-8 flex flex-1 flex-col justify-end">{preview}</div>
          <div className="mt-8 flex flex-wrap gap-3">{children}</div>
        </div>
      </article>
    </Reveal>
  )
}

export function ClosingCta() {
  const { user } = useSession()
  return (
    <LightBand>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-2">
        <CtaCard i={0} eyebrow="For clients" title="Pay for finished work, not promises." preview={<MilestoneControl />}>
          <PillLink to={user ? '/contracts' : '/register'} size="lg">
            {user ? 'Open contracts' : 'Start a protected payment'}
          </PillLink>
          <PillLink to="/calculator" tone="outline" size="lg">
            Plan milestones
          </PillLink>
        </CtaCard>
        {/* The card is opaque, so the glass pills need no backdrop blur here; blur would repaint on every lift. */}
        <CtaCard i={1} dark eyebrow="For freelancers" title="See the money before you start." preview={<EscrowGuarantee />}>
          <PillLink to={user ? '/dashboard' : '/register'} tone="glass" size="lg" className="backdrop-blur-none">
            {user ? 'Open workspace' : 'Create a free account'}
          </PillLink>
          <PillLink to="/how-it-works" tone="glass" size="lg" className="backdrop-blur-none">
            How it works
          </PillLink>
        </CtaCard>
      </div>
    </LightBand>
  )
}
