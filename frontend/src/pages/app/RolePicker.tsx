import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, BriefcaseBusiness, Laptop, Loader2, type LucideIcon } from 'lucide-react'
import { cn } from 'cn'
import { LedgerGrid } from '@/components/auth/AuthLayout'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { api, isApiError, refreshSession, type SessionUser } from '@/lib/api'

type Role = 'CLIENT' | 'FREELANCER'

const OPTIONS: readonly { role: Role; label: string; title: string; body: string; icon: LucideIcon; tint: string; selected: string }[] = [
  {
    role: 'CLIENT',
    label: 'Client',
    title: 'Hire & fund milestones',
    body: 'Create contracts, lock milestone funds in escrow, and approve deliveries.',
    icon: BriefcaseBusiness,
    tint: 'text-[#A5B4FC]',
    selected: 'data-[state=checked]:border-[#818CF8]/70 data-[state=checked]:bg-[#6366F1]/[0.07] data-[state=checked]:ring-[#818CF8]/25',
  },
  {
    role: 'FREELANCER',
    label: 'Freelancer',
    title: 'Work & get paid',
    body: 'Accept contracts, submit milestone work, and receive guaranteed payouts.',
    icon: Laptop,
    tint: 'text-[#6EE7B7]',
    selected:
      'data-[state=checked]:border-[#34D399]/60 data-[state=checked]:bg-[#34D399]/[0.05] data-[state=checked]:ring-[#34D399]/20 [&[data-state=checked]>span:first-child]:border-[#34D399] [&>span:first-child>span]:bg-[#34D399]',
  },
]

/** Stands in for the whole workspace until a new Google account has a role. AppShell decides when. */
export function RolePicker({ user }: { user: SessionUser }) {
  const navigate = useNavigate()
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
      navigate('/dashboard', { replace: true })
    })
  }

  return (
    // Always dark, like the sign-in page this follows.
    <main className="dark relative flex min-h-svh flex-col items-center justify-center bg-[#0B0B0F] px-4 py-8 text-foreground [color-scheme:dark]">
      <LedgerGrid />
      <Brand inverted className="relative mb-7" />

      <form onSubmit={submit} className="relative w-full max-w-2xl rounded-2xl border border-white/[0.08] bg-[#111116] p-5 sm:p-8">
        <span aria-hidden className="pointer-events-none absolute inset-x-8 -top-px h-px bg-linear-to-r from-transparent via-white/15 to-transparent" />
        <h1 id="role-title" className="font-heading text-2xl font-medium text-balance">
          How will you use Milestone Escrow?
        </h1>
        <p id="role-hint" className="mt-1.5 text-sm text-pretty text-muted-foreground">
          Choose your workspace role. This sets up your dashboard and can't be changed later.
        </p>

        <RadioGroup
          value={role ?? ''}
          onValueChange={(next) => setRole(next as Role)}
          disabled={busy}
          aria-labelledby="role-title"
          aria-describedby="role-hint"
          className="mt-6 sm:grid-cols-2"
        >
          {OPTIONS.map(({ role: value, label, title, body, icon: Icon, tint, selected }) => (
            <RadioCard
              key={value}
              value={value}
              aria-label={`${label}: ${title}`}
              className={cn('flex-row-reverse border-white/[0.09] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.035] sm:p-5', selected)}
            >
              <span className="flex items-center gap-2.5 text-xs font-medium text-zinc-400">
                <Icon className={cn('size-5', tint)} strokeWidth={1.7} aria-hidden />
                {label}
              </span>
              <span className="mt-3 block text-[15px] font-semibold text-zinc-100 sm:mt-5">{title}</span>
              <span className="mt-1 block text-[13px] leading-5 text-zinc-400">{body}</span>
            </RadioCard>
          ))}
        </RadioGroup>

        {error && (
          <p role="alert" className="mt-4 flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}

        <Button type="submit" disabled={!role || busy} className="mt-6 h-11 w-full rounded-xl text-[15px]">
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {role ? `Continue as ${role === 'CLIENT' ? 'Client' : 'Freelancer'}` : 'Continue'}
          {!busy && <ArrowRight data-icon="inline-end" aria-hidden className="transition-[translate] group-hover/button:translate-x-0.5" />}
        </Button>
      </form>

      {/* The way out for someone who picked the wrong Google account. */}
      <p className="relative mt-4 max-w-full text-center text-xs break-words text-zinc-400">
        Signed in as {user.email} ·{' '}
        <button
          type="button"
          disabled={busy}
          onClick={() => void run(api.auth.logout)}
          className="rounded-md px-1 py-2 font-medium text-zinc-200 transition-colors outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          Sign out
        </button>
      </p>
    </main>
  )
}
