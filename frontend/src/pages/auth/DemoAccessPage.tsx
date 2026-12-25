import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Briefcase, Check, Laptop, Loader2, Scale, ShieldCheck, type LucideIcon } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { toast } from 'sonner'
import { cn } from 'cn'
import { LedgerGrid, Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { Brand } from '@/components/brand'
import { WorkspaceSkeleton } from '@/components/page-skeleton'
import { Button } from '@/components/ui/button'
import { api, roleLabel, wasSignedIn, type UserRole } from '@/lib/api'
import { DEV_ACCOUNTS, useDemoAvailable } from '@/lib/dev'
import { demoMoneyNote, usePaymentsConfig } from '@/lib/razorpay'
import { useSession } from '@/lib/session-context'
import { useWorkspaceTheme } from '@/lib/theme'

// Full class names, so Tailwind finds them. `in-data-[state=checked]` follows the card's own state.
const LOOK: Record<UserRole, { icon: LucideIcon; body: string; card: string; tint: string; dot: string }> = {
  CLIENT: {
    icon: Briefcase,
    body: 'Create contracts, lock funds in escrow, and approve deliveries.',
    card: 'data-[state=checked]:border-indigo-400/70 data-[state=checked]:bg-indigo-500/[0.06]',
    tint: 'in-data-[state=checked]:text-indigo-400',
    dot: 'bg-indigo-400',
  },
  FREELANCER: {
    icon: Laptop,
    body: 'Accept contracts, submit work, and receive guaranteed payouts.',
    card: 'data-[state=checked]:border-emerald-400/70 data-[state=checked]:bg-emerald-500/[0.06]',
    tint: 'in-data-[state=checked]:text-emerald-400',
    dot: 'bg-emerald-400',
  },
  ARBITRATOR: {
    icon: Scale,
    body: 'Review milestone disputes and resolve escrow splits fairly.',
    card: 'data-[state=checked]:border-amber-400/70 data-[state=checked]:bg-amber-500/[0.06]',
    tint: 'in-data-[state=checked]:text-amber-400',
    dot: 'bg-amber-400',
  },
  ADMIN: {
    icon: ShieldCheck,
    body: 'Audit the full double-entry ledger and monitor platform activity.',
    card: 'data-[state=checked]:border-sky-400/70 data-[state=checked]:bg-sky-500/[0.06]',
    tint: 'in-data-[state=checked]:text-sky-400',
    dot: 'bg-sky-400',
  },
}

const FOOTER_LINK = 'rounded-md py-2 transition-colors outline-none hover:text-zinc-200 focus-visible:ring-3 focus-visible:ring-ring/50'

/** /demo: one-click sign-in to the seeded accounts. They exist only while the server runs the dev profile. */
export default function DemoAccessPage() {
  const config = usePaymentsConfig()
  const { user, status } = useSession()
  const available = useDemoAvailable()
  useWorkspaceTheme()
  const [role, setRole] = useState<UserRole | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (status === 'ready' && user) return <Navigate to="/dashboard" replace />
  if (available === false) return <Navigate to="/login" replace />
  // Probably signed in already: don't flash the picker before the redirect.
  if (status === 'loading' && wasSignedIn()) return <WorkspaceSkeleton path="/dashboard" />
  if (available === null) return <WorkspaceSkeleton path="/demo" />

  /** The page moves on by itself once the session changes. */
  async function open(next: UserRole | null) {
    const account = DEV_ACCOUNTS.find((a) => a.role === next)
    if (!account || busy) return
    setError('')
    setBusy(true)
    try {
      const me = await api.auth.login(account.email, account.password)
      toast.success(`Signed in as ${me.fullName}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Try again.')
      setBusy(false)
    }
  }

  /**
   * Enter on the selected card opens it (Radix blocks that). Arrows select the next card here because Radix
   * only moves the focus when the key is tapped quickly.
   */
  function onCardKey(e: KeyboardEvent<HTMLFormElement>) {
    const card = e.target
    if (!(card instanceof HTMLButtonElement) || card.role !== 'radio') return
    if (e.key === 'Enter' && card.value === role) e.currentTarget.requestSubmit()
    else if (/^Arrow/.test(e.key)) {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
      const from = DEV_ACCOUNTS.findIndex((a) => a.role === card.value)
      setRole(DEV_ACCOUNTS[(from + step + DEV_ACCOUNTS.length) % DEV_ACCOUNTS.length].role)
    }
  }

  return (
    // Always dark, like the sign-in page it is opened from.
    <main className="dark relative flex min-h-svh flex-col items-center justify-center bg-[#0B0B0F] px-4 py-8 text-foreground [color-scheme:dark]">
      <LedgerGrid />
      <Brand inverted className="relative mb-7" />

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          void open(role)
        }}
        onKeyDown={onCardKey}
        onPointerMove={trackPointer}
        className="group/spot relative w-full max-w-[600px] rounded-2xl border border-white/[0.08] bg-[#111116] p-7"
      >
        <Spotlight />
        <span aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
        <div className="relative">
          <h1 id="demo-title" className="font-heading text-2xl font-semibold tracking-tight text-white">
            Try Milestone Escrow
          </h1>
          <p id="demo-hint" className="mt-1.5 text-sm text-balance text-zinc-400">
            Pick a demo role to explore a <span className="whitespace-nowrap">pre-loaded</span> workspace.
            {config && ` ${demoMoneyNote(config)}.`}
          </p>

          <RadioGroup.Root
            value={role ?? ''}
            onValueChange={(next) => setRole(next as UserRole)}
            disabled={busy}
            aria-labelledby="demo-title"
            aria-describedby="demo-hint"
            className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            {DEV_ACCOUNTS.map(({ role: value, name }) => {
              const { icon: Icon, body, card, tint, dot } = LOOK[value]
              return (
                <RadioGroup.Item
                  key={value}
                  value={value}
                  onDoubleClick={() => void open(value)}
                  aria-label={`${roleLabel(value)}: ${name}`}
                  aria-describedby={`demo-${value}`}
                  className={cn(
                    'rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 text-left transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=unchecked]:hover:border-white/20 data-[state=unchecked]:hover:bg-white/[0.035]',
                    card,
                  )}
                >
                  <span className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs font-medium text-zinc-400 transition-colors in-data-[state=checked]:text-zinc-200">
                      <Icon className={cn('size-4 shrink-0 text-zinc-400 transition-colors', tint)} strokeWidth={1.75} aria-hidden />
                      {roleLabel(value)}
                    </span>
                    <span className="relative h-4 w-4 shrink-0 rounded-full border border-white/25">
                      <RadioGroup.Indicator className={cn('absolute -inset-px grid place-items-center rounded-full text-[#0B0B0F]', dot)}>
                        <Check className="size-2.5" strokeWidth={3.5} aria-hidden />
                      </RadioGroup.Indicator>
                    </span>
                  </span>
                  <span className="block text-sm font-semibold text-zinc-100">{name}</span>
                  <span id={`demo-${value}`} className="mt-1 block text-xs leading-relaxed text-balance text-zinc-400">
                    {body}
                  </span>
                </RadioGroup.Item>
              )
            })}
          </RadioGroup.Root>

          {error && (
            <p role="alert" className="mt-4 flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={!role || busy}
            className={cn(
              'mt-5 h-11 w-full rounded-xl text-[15px] disabled:pointer-events-auto disabled:cursor-not-allowed',
              role ? 'bg-indigo-500 text-white hover:bg-indigo-400 disabled:hover:bg-indigo-500' : 'border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:bg-white/[0.04] disabled:opacity-100',
            )}
          >
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {role ? `Open ${roleLabel(role)} demo` : 'Select a demo role to continue'}
            {role && !busy && <ArrowRight data-icon="inline-end" aria-hidden className="transition-[translate] group-hover/button:translate-x-0.5" />}
          </Button>
        </div>
      </form>

      <nav aria-label="Leave the demo" className="relative mt-5 flex items-center justify-center gap-3 text-xs text-zinc-400">
        <Link to="/login" className={cn('group', FOOTER_LINK)}>
          <span aria-hidden className="inline-block transition-[translate] group-hover:-translate-x-0.5">←</span> Back to sign in
        </Link>
        <span aria-hidden>·</span>
        <Link to="/" className={FOOTER_LINK}>
          Back to home
        </Link>
      </nav>
    </main>
  )
}
