import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Clock, FileText, LockKeyhole, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { formatInr } from '@/lib/api'
import { useOnStage } from '@/lib/use-on-stage'

const AMOUNT = 4_500_000 // ₹45,000 in paise
const PHASE_MS = 5000
const REVIEW_LEFT = 71 * 3600 + 59 * 60 + 48 // seconds

const PHASES = [
  { label: 'Lock', status: 'Locked in vault', color: 'text-indigo-400' },
  { label: 'Deliver', status: '72h review', color: 'text-amber-400' },
  { label: 'Release', status: 'Settled', color: 'text-emerald-400' },
] as const

/** New content mounts at once and only fades in. The old content is already gone, so two figures never overlap. */
const FADE = 'animate-in fade-in-0 [animation-duration:200ms]'
const STRIP = 'rounded-lg border border-white/[0.08] bg-white/[0.02]'

function Amount({ icon: Icon, iconClass, children }: { icon: LucideIcon; iconClass: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      {/* Centred on the figure's 32px line, not on both lines. */}
      <Icon className={cn('mt-1.5 size-5 shrink-0', iconClass)} strokeWidth={1.8} aria-hidden />
      <div className="min-w-0">
        <p className="text-2xl leading-8 font-semibold tracking-tight text-white tabular-nums">{formatInr(AMOUNT)}</p>
        <p className="text-sm leading-5 text-zinc-300">{children}</p>
      </div>
    </div>
  )
}

function Entry({ side, account }: { side: 'DR' | 'CR'; account: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-xs leading-4 font-medium text-zinc-400">{side}</span>
      <span className="mt-0.5 block truncate text-sm leading-5 font-medium text-zinc-100">{account}</span>
    </span>
  )
}

function LockStage() {
  return (
    <>
      <Amount icon={LockKeyhole} iconClass="text-indigo-400">
        Secured in escrow before kickoff
      </Amount>
      <div className={cn(STRIP, 'flex h-[68px] items-center gap-4 px-4')}>
        <Entry side="DR" account="Aarav Mehta" />
        <span className="flex flex-1 items-center" aria-hidden>
          <span className="h-px flex-1 bg-white/[0.14]" />
          <ArrowRight className="-ml-1 size-4 shrink-0 text-zinc-400" />
        </span>
        <Entry side="CR" account="Escrow Vault" />
      </div>
    </>
  )
}

/** Mounts with the Deliver phase, so it always starts from the same time. */
function ReviewClock({ running }: { running: boolean }) {
  const [left, setLeft] = useState(REVIEW_LEFT)
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(t)
  }, [running])
  const two = (n: number) => String(n).padStart(2, '0')
  return (
    <>
      <Clock className="size-3.5 shrink-0 self-center text-amber-400" aria-hidden />
      <span className="text-xs font-medium text-amber-400 tabular-nums">
        {two(Math.floor(left / 3600))}:{two(Math.floor(left / 60) % 60)}:{two(left % 60)}
      </span>
    </>
  )
}

function DeliverStage({ running }: { running: boolean }) {
  const pill = 'inline-flex h-9 items-center justify-center rounded-lg border px-3.5 text-[13px] font-medium whitespace-nowrap select-none'
  return (
    <>
      <div className={cn(STRIP, 'flex h-11 items-center gap-2 px-3 text-xs sm:px-3.5 sm:text-[13px]')}>
        <FileText className="size-4 shrink-0 text-zinc-400" strokeWidth={1.8} aria-hidden />
        <span className="min-w-0 truncate font-medium text-zinc-100">landing-v2-final.fig</span>
        <span className="text-zinc-400" aria-hidden>
          ·
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-300">
          SHA-256 verified <Check className="size-3.5 max-sm:hidden" aria-hidden />
        </span>
      </div>
      <p className="flex items-baseline gap-1.5 text-sm text-zinc-300">
        <ReviewClock running={running} /> left to review
      </p>
      {/* A preview of the client's controls, not working buttons. */}
      <div className="flex gap-2">
        <span className={cn(pill, 'border-indigo-400/40 bg-indigo-400/[0.14] text-indigo-100')}>Approve &amp; release</span>
        <span className={cn(pill, 'border-white/[0.12] text-zinc-200')}>Request change</span>
      </div>
    </>
  )
}

function ReleaseStage() {
  return (
    <>
      <Amount icon={Wallet} iconClass="text-emerald-400">
        settled to Priya Nair
      </Amount>
      <div className={cn(STRIP, 'flex h-[68px] justify-center gap-1.5 px-4 max-sm:flex-col sm:items-center sm:justify-between')}>
        <p className="text-[13px] leading-5 text-zinc-300">₹0 platform fee · Zero rounding loss</p>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-xs leading-4 font-medium text-emerald-400">
          <Check className="size-3.5" aria-hidden /> Receipt verified
        </span>
      </div>
    </>
  )
}

/**
 * One milestone contract as the product shows it: locked, in review, settled. It plays through the three phases until
 * the visitor picks one. The stage has a fixed height, so the card never changes size.
 */
export function EngineCard() {
  const host = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const onStage = useOnStage(host)
  const [phase, setPhase] = useState(0)
  const [held, setHeld] = useState(false)
  const playing = onStage && !held && !reduce
  const { status, color } = PHASES[phase]

  useEffect(() => {
    if (!playing) return
    const t = window.setTimeout(() => setPhase((p) => (p + 1) % PHASES.length), PHASE_MS)
    return () => window.clearTimeout(t)
  }, [phase, playing])

  return (
    <div ref={host} onPointerMove={trackPointer} className="group/spot relative rounded-2xl border border-white/[0.08] bg-[#101015] p-6">
      <Spotlight />
      <span aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-white/20 to-transparent" />

      <div className="relative flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-zinc-100">Product landing page</p>
          <p className="mt-0.5 text-xs text-zinc-400">Milestone 1 of 3</p>
        </div>
        <span key={phase} className={cn('flex shrink-0 items-center gap-1.5 text-xs leading-4 font-medium', FADE, color)}>
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {status}
        </span>
      </div>

      <div className="relative mt-5 border-t border-white/[0.07] pt-6">
        <div key={phase} data-stage={phase} className={cn('flex h-[148px] flex-col justify-between', FADE)}>
          {phase === 0 && <LockStage />}
          {phase === 1 && <DeliverStage running={onStage && !reduce} />}
          {phase === 2 && <ReleaseStage />}
        </div>
      </div>

      <div className="relative mt-5 grid grid-cols-3 gap-3" role="group" aria-label="Escrow phases">
        {PHASES.map(({ label }, i) => (
          <button
            key={label}
            type="button"
            aria-pressed={phase === i}
            onClick={() => {
              setHeld(true)
              setPhase(i)
            }}
            className={cn(
              'relative flex h-11 items-center gap-1.5 rounded-sm text-left text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              phase === i ? 'text-white' : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            <span className="tabular-nums">0{i + 1}</span>
            {label}
            <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden rounded-full bg-white/[0.1]">
              {phase === i && (
                <motion.span
                  key={String(playing)}
                  className="absolute inset-0 origin-left bg-indigo-400"
                  initial={{ scaleX: playing ? 0 : 1 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: PHASE_MS / 1000, ease: 'linear' }}
                />
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
