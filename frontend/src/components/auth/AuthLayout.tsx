import { useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, MotionConfig, easeInOut, motion, useTransform, type MotionValue } from 'framer-motion'
import { AlertCircle, ArrowRight, BriefcaseBusiness, Clock, Eye, EyeOff, Laptop, Loader2, Lock, LockKeyhole, ReceiptText, Wallet, type LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import { useEscrowClock } from '@/components/auth/use-escrow-clock'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { roleLabel, type UserRole } from '@/lib/api'
import type { DevAccount } from '@/lib/dev'
import { GOOGLE_SIGN_IN_URL } from '@/lib/google-auth'
import { initials } from '@/lib/domain'

// The sign-in and create-account screen. One milestone's money, followed from funding to payout, fills the left
// panel. On the right the form stands alone, with the demo accounts grouped under it.

export type AuthMode = 'login' | 'register'

export interface AuthValues {
  fullName: string
  email: string
  password: string
  role: UserRole
}

/** Everything AuthPage hands over. The layout owns no auth logic. */
export interface AuthLayoutProps {
  mode: AuthMode
  onModeChange: (next: AuthMode) => void
  values: AuthValues
  onChange: (patch: Partial<AuthValues>) => void
  onSubmit: (e: FormEvent) => void
  busy: boolean
  error: string
  fieldErrors: Partial<Record<keyof AuthValues, string>>
  google: {
    /** Google was the last sign-in method used in this browser. */
    lastUsed: boolean
    /** Runs on click, just before the browser leaves for Google. */
    onLeave: () => void
  }
  demo: {
    /** Empty unless the server runs the dev profile. */
    accounts: readonly DevAccount[]
    /** Email of the account being signed in, if any. */
    busy: string | null
    onSignIn: (account: DevAccount) => void
  }
}

const SPRING = { type: 'spring', stiffness: 420, damping: 36 } as const

const FIELD =
  'h-11 rounded-xl border-white/[0.12] bg-[#0B0B0F] px-3 placeholder:text-[#7F7F8A] dark:bg-[#0B0B0F] hover:border-white/20 focus-visible:border-[#6366F1] focus-visible:ring-[#6366F1]/30'

const GUARANTEES: readonly [LucideIcon, string][] = [
  [Lock, 'Locked upfront'],
  [Clock, '72h auto-release'],
  [ReceiptText, 'Every rupee traced'],
]

const ROLE_BADGE: Record<DevAccount['role'], string> = {
  CLIENT: 'border-[#818CF8]/35 bg-[#6366F1]/15 text-[#A5B4FC]',
  FREELANCER: 'border-[#34D399]/30 bg-[#34D399]/10 text-[#6EE7B7]',
  ARBITRATOR: 'border-[#FBBF24]/30 bg-[#FBBF24]/10 text-[#FCD34D]',
  ADMIN: 'border-[#94A3B8]/35 bg-[#94A3B8]/10 text-[#CBD5E1]',
}

/** Hands the pointer position to <Spotlight> as CSS variables, without re-rendering. */
export function trackPointer(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return
  const box = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--mx', `${e.clientX - box.left - e.currentTarget.clientLeft}px`)
  e.currentTarget.style.setProperty('--my', `${e.clientY - box.top - e.currentTarget.clientTop}px`)
}

/**
 * Pointer light for a 1px-bordered `relative group/spot` parent that calls `trackPointer`: a faint sheen on the
 * surface and a brighter one on the border. Plain gradients that only fade in and out, invisible at rest.
 */
export function Spotlight() {
  const fade = 'pointer-events-none absolute rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/spot:opacity-100 motion-reduce:hidden'
  return (
    <>
      <span aria-hidden className={cn(fade, 'inset-0 bg-[radial-gradient(320px_circle_at_var(--mx,50%)_var(--my,0px),rgba(255,255,255,0.03),transparent)]')} />
      <span
        aria-hidden
        className={cn(
          fade,
          '-inset-px p-px [mask-composite:exclude]! [mask:linear-gradient(#000_0_0)_content-box,linear-gradient(#000_0_0)]',
          'bg-[radial-gradient(160px_circle_at_var(--mx,50%)_var(--my,0px),rgba(255,255,255,0.22),transparent),radial-gradient(420px_circle_at_var(--mx,50%)_var(--my,0px),rgba(129,140,248,0.12),transparent)]',
        )}
      />
    </>
  )
}

function PasswordField({ value, onChange, mode, invalid }: { value: string; onChange: (v: string) => void; mode: AuthMode; invalid: boolean }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        id="password"
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        placeholder="••••••••"
        aria-invalid={invalid || undefined}
        aria-describedby="password-error password-hint"
        className={cn(FIELD, 'pr-11')}
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        <AnimatePresence initial={false}>
          <motion.span
            key={show ? 'hide' : 'show'}
            className="[grid-area:1/1]"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18 }}
          >
            {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  )
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4 shrink-0" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A10.96 10.96 0 0 0 12 1 11 11 0 0 0 2.18 7.06L5.84 9.9C6.71 7.31 9.14 5.38 12 5.38Z" />
    </svg>
  )
}

function GoogleSignIn({ lastUsed, onLeave }: AuthLayoutProps['google']) {
  return (
    <>
      <a
        href={GOOGLE_SIGN_IN_URL}
        onClick={onLeave}
        className="relative mt-4 flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-white/[0.1] bg-white/[0.04] text-sm font-medium text-zinc-100 transition-colors outline-none hover:bg-white/[0.08] focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <GoogleMark />
        Continue with Google
        {lastUsed && (
          <span className="absolute right-2.5 rounded border border-white/[0.08] bg-white/[0.04] px-1.5 text-[10px] leading-4 font-medium tracking-wide text-zinc-400 uppercase">
            Last used
          </span>
        )}
      </a>
      <div className="mt-4 flex items-center gap-3 text-xs text-zinc-400">
        <span aria-hidden className="h-px flex-1 bg-white/[0.08]" />
        or
        <span aria-hidden className="h-px flex-1 bg-white/[0.08]" />
      </div>
    </>
  )
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <motion.p id={id} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="text-xs font-medium text-destructive">
      {children}
    </motion.p>
  )
}

// Seconds on the shared 7.6 s clock. The last phase hands over to the first across the loop point, so phase 1 is
// also what a reduced-motion still shows.
const PHASES = [
  { status: 'Funded', entry: 'Milestone #1 funded by Client', color: 'text-[#A5B4FC]', at: [0, 2.45, 2.6, 7.4, 7.58], opacity: [1, 1, 0, 0, 1] },
  { status: 'Locked in vault', entry: 'Held safely · 72h review protection active', color: 'text-[#6EE7B7]', at: [2.55, 2.75, 3.85, 4], opacity: [0, 1, 1, 0] },
  { status: 'Released', entry: '₹35,000.00 settled · Zero rounding loss', color: 'text-[#E8C99B]', at: [3.95, 4.15, 7.25, 7.42], opacity: [0, 1, 1, 0] },
] as const

function Status({ clock, index }: { clock: MotionValue<number>; index: number }) {
  const { status, color, at, opacity } = PHASES[index]
  return (
    <motion.span className={cn('flex items-center justify-center gap-1.5 [grid-area:1/1]', color)} style={{ opacity: useTransform(clock, [...at], [...opacity]) }}>
      <span className="size-1.5 rounded-full bg-current" />
      {status}
    </motion.span>
  )
}

function LedgerEntry({ clock, index }: { clock: MotionValue<number>; index: number }) {
  const { entry, at, opacity } = PHASES[index]
  return (
    <motion.span className="[grid-area:1/1]" style={{ opacity: useTransform(clock, [...at], [...opacity]) }}>
      {entry}
    </motion.span>
  )
}

/** A straight track, placed by its parent from one node's edge to the next, with a light that slides through it. Only the strip's transform changes. */
function Beam({ clock, window, colors, className }: { clock: MotionValue<number>; window: [number, number]; colors: [string, string]; className: string }) {
  // The strip is 60% of the track: -100% parks it before the start, 167% past the end.
  const x = useTransform(clock, window, ['-100%', '167%'], { ease: easeInOut })
  const background = `linear-gradient(to right, transparent, ${colors[0]} 55%, ${colors[1]} 85%, transparent)`
  return (
    <div className={cn('absolute top-1/2 h-2 -translate-y-1/2 overflow-hidden', className)}>
      <span className="absolute inset-x-0 top-[3px] h-0.5 bg-white/[0.12]" />
      <motion.div className="relative h-full w-[60%] will-change-transform" style={{ x }}>
        <span className="absolute inset-0 opacity-[0.18]" style={{ background }} />
        <span className="absolute inset-x-0 top-[3px] h-0.5" style={{ background }} />
      </motion.div>
    </div>
  )
}

/** `lit` is when the money is at this node: fade in, hold, fade out. */
function StageNode({ clock, icon: Icon, label, tint, lit, vault, className }: { clock: MotionValue<number>; icon: LucideIcon; label: string; tint: string; lit: [number, number, number, number]; vault?: boolean; className: string }) {
  const opacity = useTransform(clock, lit, [0, 1, 1, 0])
  const size = vault ? 'size-5' : 'size-[18px]'
  return (
    <div className={cn('absolute top-1/2 -translate-x-1/2 -translate-y-1/2', className)}>
      <div className={cn('relative grid place-items-center border border-white/[0.14] bg-[#18181F] text-zinc-200', vault ? 'size-12 rounded-2xl' : 'size-10 rounded-[13px]')}>
        {vault && <span className="absolute -inset-[6px] rounded-[21px] border border-white/[0.07]" />}
        <Icon className={size} strokeWidth={1.6} />
        <motion.span className={cn('absolute -inset-px grid place-items-center rounded-[inherit] border border-current bg-[#18181F]', tint)} style={{ opacity }}>
          <Icon className={size} strokeWidth={1.6} />
        </motion.span>
        {vault && <VaultPulse clock={clock} />}
      </div>
      {/* Centred on the node, not the box, so all three labels share one baseline. */}
      <span className="absolute top-1/2 left-1/2 mt-[38px] grid -translate-x-1/2 text-xs leading-4 font-medium whitespace-nowrap text-zinc-400">
        <span className="[grid-area:1/1]">{label}</span>
        <motion.span className="text-white [grid-area:1/1]" style={{ opacity }}>
          {label}
        </motion.span>
      </span>
    </div>
  )
}

function VaultPulse({ clock }: { clock: MotionValue<number> }) {
  const opacity = useTransform(clock, [2.5, 2.85, 4.2], [0, 0.75, 0])
  const scale = useTransform(clock, [2.5, 4.2], [1, 1.4], { ease: easeInOut })
  return <motion.span className="absolute -inset-px rounded-2xl border border-[#34D399]" style={{ opacity, scale }} />
}

/** Decorative: the same promises are in the text around it. */
function EscrowShowcase({ className }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const clock = useEscrowClock(host)
  return (
    <div ref={host} aria-hidden className={cn('relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[#101016]', className)}>
      <span className="absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-white/20 to-transparent" />
      <div className="flex h-14 items-center justify-between gap-2 border-b border-white/[0.06] pr-3 pl-4 text-[13px] font-medium whitespace-nowrap text-zinc-100 xl:text-sm">
        <span className="min-w-0 truncate">Logo &amp; identity system</span>
        <span className="flex shrink-0 items-center gap-2 xl:gap-3">
          <span className="tabular-nums">₹35,000.00</span>
          {/* Fixed width: the amount beside it never moves when the status changes. */}
          <span className="grid w-[104px] shrink-0 justify-center rounded-md border border-white/[0.08] bg-white/[0.03] py-[3px] text-[11px] leading-4 xl:w-[132px]">
            {PHASES.map(({ status }, i) => (
              <Status key={status} clock={clock} index={i} />
            ))}
          </span>
        </span>
      </div>
      <div className="relative h-[clamp(168px,25svh,232px)]">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.09)_0.75px,transparent_1.25px)] bg-size-[20px_20px] bg-position-[center_center] [mask-image:radial-gradient(ellipse_60%_60%_at_50%_50%,#000,transparent)]" />
        {/* Raised a little so nodes and labels together sit in the middle. Beams run edge to edge: half a 40px node
            from the outer centres, half the 48px vault from the middle. */}
        <div className="absolute inset-x-0 -top-3 bottom-3">
          <Beam clock={clock} window={[0.2, 2.8]} colors={['#6366F1', '#818CF8']} className="right-[calc(50%+24px)] left-[calc(15%+20px)]" />
          <Beam clock={clock} window={[3.9, 6.5]} colors={['#34D399', '#E8C99B']} className="right-[calc(15%+20px)] left-[calc(50%+24px)]" />
          <StageNode clock={clock} icon={Wallet} label="Client" tint="text-[#A5B4FC]" lit={[0.1, 0.45, 1.3, 1.9]} className="left-[15%]" />
          <StageNode clock={clock} icon={LockKeyhole} label="Escrow Vault" tint="text-[#6EE7B7]" lit={[1.8, 2.3, 4.1, 4.7]} vault className="left-1/2" />
          <StageNode clock={clock} icon={BriefcaseBusiness} label="Freelancer" tint="text-[#E8C99B]" lit={[5.3, 5.8, 6.9, 7.5]} className="left-[85%]" />
        </div>
      </div>
      <div className="flex h-11 items-center gap-2.5 border-t border-white/[0.07] px-4 whitespace-nowrap">
        <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-[10px] leading-[14px] font-semibold tracking-wider text-zinc-400">LEDGER</span>
        <span className="grid font-mono text-[11px] text-zinc-300 tabular-nums xl:text-xs">
          {PHASES.map(({ entry }, i) => (
            <LedgerEntry key={entry} clock={clock} index={i} />
          ))}
        </span>
      </div>
    </div>
  )
}

function StoryPanel() {
  return (
    <aside className="hidden px-10 py-10 lg:flex lg:flex-col">
      {/* Everything in this column starts on the same left edge. */}
      <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <Brand inverted className="self-start" />
        <div className="my-auto py-8">
          <h2 className="font-heading text-[30px] leading-[1.12] font-medium tracking-[-0.025em] text-white xl:text-[36px]">
            Money waits in escrow.
            <br />
            <span className="text-zinc-400">Not with either of you.</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-400">Funded before kickoff, released on approval or after a 72h review.</p>
          <EscrowShowcase className="mt-7" />
          <ul className="mt-2.5 grid grid-cols-3 gap-2.5">
            {GUARANTEES.map(([Icon, label]) => (
              <li
                key={label}
                className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-1 py-2.5 text-[11px] leading-4 font-medium whitespace-nowrap text-zinc-300 xl:flex-row xl:gap-2 xl:px-2 xl:text-xs"
              >
                <Icon className="size-3.5 shrink-0 text-zinc-100" strokeWidth={1.9} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>
        {/* As tall as the brand row, so the showcase centres on the same line as the form. */}
        <p className="flex h-8 items-end text-xs text-zinc-400">Payments are simulated · Amounts in Indian rupees</p>
      </div>
    </aside>
  )
}

function DemoAccounts({ accounts, busy, onSignIn }: AuthLayoutProps['demo']) {
  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25 }}
      aria-labelledby="demo-accounts-title"
      className="mt-3 overflow-hidden rounded-xl border border-white/[0.08] bg-[#101015]"
    >
      <div className="flex h-9 items-center justify-between border-b border-white/[0.06] px-3">
        <h2 id="demo-accounts-title" className="font-sans text-xs font-medium text-zinc-300">
          Quick demo access
        </h2>
        <span className="text-[11px] text-zinc-400 tabular-nums">{accounts.length} roles</span>
      </div>
      <div className="grid grid-cols-2">
        {accounts.map((a) => (
          <button
            key={a.email}
            type="button"
            disabled={busy !== null}
            onClick={() => onSignIn(a)}
            className="group flex min-h-13 items-center gap-2 border-t border-white/[0.06] px-2.5 py-2 text-left transition-colors outline-none odd:border-r nth-[-n+2]:border-t-0 hover:bg-white/[0.035] focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-inset active:bg-white/[0.05] disabled:opacity-60 sm:gap-2.5 sm:px-3"
          >
            <span aria-hidden className={cn('grid size-7 shrink-0 place-items-center rounded-lg border text-[10px] font-semibold', ROLE_BADGE[a.role])}>
              {busy === a.email ? <Loader2 className="size-3.5 animate-spin" /> : initials(a.name)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs leading-4 font-medium text-zinc-100">{a.name}</span>
              <span className="block text-[11px] leading-4 text-zinc-400">{roleLabel(a.role)}</span>
            </span>
            <ArrowRight
              aria-hidden
              className="size-3.5 shrink-0 text-zinc-500 transition-[translate,color] group-focus-visible:translate-x-0.5 group-focus-visible:text-zinc-100 group-enabled:group-hover:translate-x-0.5 group-enabled:group-hover:text-zinc-100"
            />
          </button>
        ))}
      </div>
    </motion.section>
  )
}

/** A faint 44px ledger that fades out before the edges. Sits behind a `relative` parent's content. */
export function LedgerGrid() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-size-[44px_44px] [mask-image:radial-gradient(ellipse_70%_65%_at_50%_45%,#000_25%,transparent_100%)]"
    />
  )
}

export function AuthLayout({ mode, onModeChange, values, onChange, onSubmit, busy, error, fieldErrors, google, demo }: AuthLayoutProps) {
  return (
    <MotionConfig reducedMotion="user">
      {/* Always dark, whatever the workspace preference: both halves share one obsidian base. */}
      <div className="dark grid min-h-svh bg-[#0B0B0F] text-foreground [color-scheme:dark] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <StoryPanel />

        <main className="relative flex min-w-0 flex-col items-center justify-center px-4 py-8 sm:px-8 sm:py-10 lg:border-l lg:py-5 lg:border-white/[0.06]">
          <LedgerGrid />
          <Brand className="relative mb-8 lg:hidden" />

          <div className="relative w-full max-w-md">
            {/* `layout` eases the height change between the two forms with transforms only. */}
            <motion.div
              layout
              layoutDependency={mode}
              transition={SPRING}
              style={{ borderRadius: 16 }}
              onPointerMove={trackPointer}
              className="group/spot relative border border-white/[0.08] bg-[#111116] p-6 sm:px-8 sm:py-7"
            >
              <Spotlight />
              <span aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
              <motion.div layout="position" layoutDependency={mode} transition={SPRING} className="relative">
                <Tabs value={mode} onValueChange={(next) => onModeChange(next as AuthMode)}>
                  <TabsList className="grid h-10! w-full grid-cols-2 rounded-xl border border-white/[0.06] bg-[#0B0B0F]">
                    {(['login', 'register'] as const).map((value) => (
                      <TabsTrigger
                        key={value}
                        value={value}
                        className="rounded-lg text-muted-foreground group-data-[variant=default]/tabs-list:data-active:shadow-none data-active:bg-transparent data-active:text-foreground dark:data-active:border-transparent dark:data-active:bg-transparent"
                      >
                        {mode === value && (
                          <motion.span layoutId="auth-mode-pill" transition={SPRING} className="absolute inset-0 rounded-lg border border-white/[0.08] bg-[#1C1C24]" />
                        )}
                        <span className="relative">{value === 'login' ? 'Sign in' : 'Create account'}</span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>

                <motion.div key={mode} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
                  <h1 className="mt-6 font-heading text-2xl font-medium">{mode === 'login' ? 'Welcome back' : 'Open your free account'}</h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {mode === 'login' ? 'Sign in to see your contracts and escrow.' : 'Takes a minute. No card needed.'}
                  </p>

                  {error && (
                    <motion.div
                      role="alert"
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18 }}
                      className="mt-4 flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
                    >
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{error}</span>
                    </motion.div>
                  )}

                  <GoogleSignIn {...google} />

                  <form className="mt-3 space-y-3.5" onSubmit={onSubmit} noValidate>
                    {mode === 'register' && (
                      <div className="space-y-1.5">
                        <Label htmlFor="fullName">Full name</Label>
                        <Input
                          id="fullName"
                          value={values.fullName}
                          onChange={(e) => onChange({ fullName: e.target.value })}
                          autoComplete="name"
                          placeholder="Ananya Rao"
                          aria-invalid={!!fieldErrors.fullName || undefined}
                          aria-describedby="fullName-error"
                          className={FIELD}
                        />
                        <FieldError id="fullName-error">{fieldErrors.fullName}</FieldError>
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email"
                        type="email"
                        value={values.email}
                        onChange={(e) => onChange({ email: e.target.value })}
                        autoComplete="email"
                        placeholder="you@example.com"
                        aria-invalid={!!fieldErrors.email || undefined}
                        aria-describedby="email-error"
                        className={FIELD}
                      />
                      <FieldError id="email-error">{fieldErrors.email}</FieldError>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="password">Password</Label>
                      <PasswordField value={values.password} onChange={(password) => onChange({ password })} mode={mode} invalid={!!fieldErrors.password} />
                      {mode === 'register' && !fieldErrors.password && (
                        <p id="password-hint" className="text-xs text-muted-foreground">8 to 72 characters.</p>
                      )}
                      <FieldError id="password-error">{fieldErrors.password}</FieldError>
                    </div>

                    {mode === 'register' && (
                      <fieldset>
                        <legend className="mb-2 text-sm font-medium">I want to</legend>
                        <RadioGroup value={values.role} onValueChange={(role) => onChange({ role: role as UserRole })} className="grid-cols-2">
                          <RadioCard value="CLIENT" aria-label="Client: hire and pay">
                            <span className="flex items-center gap-2 text-sm font-semibold">
                              <BriefcaseBusiness className="size-4 text-primary" aria-hidden />
                              Hire &amp; pay
                            </span>
                            <span className="block text-xs text-muted-foreground">I’m a client</span>
                          </RadioCard>
                          <RadioCard value="FREELANCER" aria-label="Freelancer: do the work and get paid">
                            <span className="flex items-center gap-2 text-sm font-semibold">
                              <Laptop className="size-4 text-primary" aria-hidden />
                              Get paid
                            </span>
                            <span className="block text-xs text-muted-foreground">I’m a freelancer</span>
                          </RadioCard>
                        </RadioGroup>
                      </fieldset>
                    )}

                    <Button type="submit" disabled={busy} className="mt-2 h-11 w-full rounded-xl text-[15px]">
                      {busy && <Loader2 className="animate-spin" aria-hidden />}
                      {mode === 'login' ? 'Sign in' : 'Create account'}
                      {!busy && <ArrowRight data-icon="inline-end" aria-hidden className="transition-[translate] group-hover/button:translate-x-0.5" />}
                    </Button>
                  </form>
                </motion.div>
              </motion.div>
            </motion.div>

            {mode === 'login' && demo.accounts.length > 0 && <DemoAccounts {...demo} />}

            <p className="mt-3 text-center text-xs text-zinc-400">
              <Link to="/" className="group inline-block rounded-md px-3 py-2 transition-colors outline-none hover:text-zinc-200 focus-visible:ring-3 focus-visible:ring-ring/50">
                <span aria-hidden className="inline-block transition-[translate] group-hover:-translate-x-0.5">←</span> Back to home
              </Link>
            </p>
          </div>
        </main>
      </div>
    </MotionConfig>
  )
}
