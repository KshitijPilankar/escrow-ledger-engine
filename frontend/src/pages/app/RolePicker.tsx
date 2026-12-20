import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { AlertCircle, ArrowRight, BriefcaseBusiness, Check, Laptop, Loader2, type LucideIcon } from 'lucide-react'
import { RadioGroup } from 'radix-ui'
import { cn } from 'cn'
import { LedgerGrid, Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { api, isApiError, refreshSession, type SessionUser } from '@/lib/api'

type Role = 'CLIENT' | 'FREELANCER'

// Full class names, so Tailwind finds them. `in-data-[state=checked]` follows the card's own state.
const OPTIONS: readonly { role: Role; label: string; title: string; body: string; icon: LucideIcon; card: string; tint: string; dot: string }[] = [
  {
    role: 'CLIENT',
    label: 'Client',
    title: 'Hire & fund milestones',
    body: 'Create contracts, lock funds in escrow, and approve deliveries.',
    icon: BriefcaseBusiness,
    card: 'data-[state=checked]:border-indigo-400/70 data-[state=checked]:bg-indigo-500/[0.06]',
    tint: 'in-data-[state=checked]:border-indigo-400/35 in-data-[state=checked]:bg-indigo-500/15 in-data-[state=checked]:text-[#A5B4FC]',
    dot: 'bg-indigo-400',
  },
  {
    role: 'FREELANCER',
    label: 'Freelancer',
    title: 'Work & get paid',
    body: 'Accept contracts, submit work, and receive guaranteed payouts.',
    icon: Laptop,
    card: 'data-[state=checked]:border-emerald-400/70 data-[state=checked]:bg-emerald-500/[0.06]',
    tint: 'in-data-[state=checked]:border-emerald-400/30 in-data-[state=checked]:bg-emerald-500/12 in-data-[state=checked]:text-[#6EE7B7]',
    dot: 'bg-emerald-400',
  },
]

/** The /onboarding screen for a new Google account. AppShell guards it, and opens the dashboard once the role is set. */
export function RolePicker({ user }: { user: SessionUser }) {
  const [role, setRole] = useState<Role | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(action: () => Promise<unknown>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!role || busy) return
    void run(async () => {
      try {
        await api.auth.chooseRole(role)
      } catch (err) {
        // Already chosen on another device: carry on with that role.
        if (!isApiError(err) || err.code !== 'ROLE_ALREADY_SELECTED') throw err
        await refreshSession()
      }
    })
  }

  /**
   * Enter on the selected card confirms it (Radix blocks that). Arrows select the other card here because Radix
   * only moves the focus when the key is tapped quickly.
   */
  function onCardKey(e: KeyboardEvent<HTMLFormElement>) {
    const card = e.target
    if (!(card instanceof HTMLButtonElement) || card.role !== 'radio') return
    if (e.key === 'Enter' && card.value === role) e.currentTarget.requestSubmit()
    else if (/^Arrow/.test(e.key)) setRole(card.value === 'CLIENT' ? 'FREELANCER' : 'CLIENT')
  }

  return (
    // Always dark, like the sign-in page this follows.
    <main className="dark relative flex min-h-svh flex-col items-center justify-center bg-[#0B0B0F] px-4 py-8 text-foreground [color-scheme:dark]">
      <LedgerGrid />
      <Brand inverted className="relative mb-7" />

      <form
        onSubmit={submit}
        onKeyDown={onCardKey}
        onPointerMove={trackPointer}
        className="group/spot relative w-full max-w-[580px] rounded-2xl border border-white/[0.08] bg-[#111116] p-7 sm:p-8"
      >
        <Spotlight />
        <span aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
        <div className="relative">
          <p className="text-[11px] leading-4 font-medium tracking-[0.14em] text-zinc-400 uppercase">Account setup</p>
          <h1 id="role-title" className="mt-2 font-heading text-2xl font-medium text-balance">
            How will you use Milestone Escrow?
          </h1>
          <p id="role-hint" className="mt-1.5 text-sm text-balance text-muted-foreground">
            Choose your workspace role. This sets up your dashboard and can't be changed later.
          </p>

          <RadioGroup.Root
            value={role ?? ''}
            onValueChange={(next) => setRole(next as Role)}
            disabled={busy}
            aria-labelledby="role-title"
            aria-describedby="role-hint"
            className="mt-6 grid gap-3 sm:grid-cols-2"
          >
            {OPTIONS.map(({ role: value, label, title, body, icon: Icon, card, tint, dot }) => (
              <RadioGroup.Item
                key={value}
                value={value}
                aria-label={`${label}: ${title}`}
                aria-describedby={`role-${value}`}
                className={cn(
                  'rounded-xl border border-white/[0.09] bg-white/[0.02] p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=unchecked]:hover:border-white/20 data-[state=unchecked]:hover:bg-white/[0.035]',
                  card,
                )}
              >
                <span className="flex items-center gap-2.5">
                  <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-zinc-300 transition-colors', tint)}>
                    <Icon className="size-[18px]" strokeWidth={1.7} aria-hidden />
                  </span>
                  <span className={cn('rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[11px] leading-4 font-medium text-zinc-300 transition-colors', tint)}>{label}</span>
                  <span className="relative ml-auto h-4 w-4 shrink-0 self-start rounded-full border border-white/25">
                    <RadioGroup.Indicator className={cn('absolute -inset-px grid place-items-center rounded-full text-[#0B0B0F]', dot)}>
                      <Check className="size-2.5" strokeWidth={3.5} aria-hidden />
                    </RadioGroup.Indicator>
                  </span>
                </span>
                <span className="mt-4 block text-[15px] leading-5 font-semibold text-zinc-100">{title}</span>
                <span id={`role-${value}`} className="mt-1.5 block text-[13px] leading-5 text-balance text-zinc-400">
                  {body}
                </span>
              </RadioGroup.Item>
            ))}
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
              'mt-6 h-11 w-full rounded-xl text-[15px] disabled:pointer-events-auto disabled:cursor-not-allowed',
              role ? 'bg-indigo-500 text-white hover:bg-indigo-400 disabled:hover:bg-indigo-500' : 'border-white/[0.08] bg-white/[0.04] text-zinc-500 hover:bg-white/[0.04] disabled:opacity-100',
            )}
          >
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {role ? `Continue as ${role === 'CLIENT' ? 'Client' : 'Freelancer'}` : 'Select a role to continue'}
            {role && !busy && <ArrowRight data-icon="inline-end" aria-hidden className="transition-[translate] group-hover/button:translate-x-0.5" />}
          </Button>
        </div>
      </form>

      {/* The way out for someone who picked the wrong Google account. */}
      <p className="relative mt-4 max-w-full text-center text-xs break-words text-zinc-400">
        Signed in as {user.email} ·
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(api.auth.logout)}
          className="rounded-md px-1 py-2 text-zinc-300 underline decoration-white/20 underline-offset-4 transition-colors outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Sign out
        </button>
      </p>
    </main>
  )
}
