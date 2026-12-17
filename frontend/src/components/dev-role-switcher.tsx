import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Loader2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { api, roleLabel } from '@/lib/api'
import { DEV_ACCOUNTS, useDevMode, type DevAccount } from '@/lib/dev'
import { initials } from '@/lib/domain'
import { useSession } from '@/lib/session-context'

/** Signs in as a seeded role in one click. Other tabs hear about it on BroadcastChannel('escrow-session'). */
export function useDevSwitch() {
  const navigate = useNavigate()
  const location = useLocation()
  const [busy, setBusy] = useState<string | null>(null)

  async function switchTo(account: DevAccount) {
    setBusy(account.email)
    try {
      const user = await api.auth.login(account.email, account.password)
      toast.success(`Signed in as ${user.fullName}`, { description: `${roleLabel(user.role)} view` })
      const onInspector = location.pathname.startsWith('/inspector')
      if (onInspector && user.role !== 'ARBITRATOR') navigate('/inspector', { replace: true })
      else navigate('/dashboard', { replace: location.pathname.startsWith('/dashboard') })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not switch role. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return { switchTo, busy }
}

type Variant = 'bar' | 'pills' | 'dock'

export function DevRoleSwitcher({ variant = 'pills', className }: { variant?: Variant; className?: string }) {
  const dev = useDevMode()
  const { user } = useSession()
  const { switchTo, busy } = useDevSwitch()
  if (!dev) return null

  if (variant === 'bar') {
    return (
      <div className={cn('border-b border-amber-200/70 bg-amber-50/90 text-amber-900', className)} role="region" aria-label="Developer role switcher">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5 text-xs sm:px-6">
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-200/70 px-1.5 py-0.5 font-bold tracking-wide">
            <Wrench className="size-3" aria-hidden /> DEV ONLY
          </span>
          <span className="font-medium">{user ? 'Viewing as' : 'Sign in as'}</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Role">
            {DEV_ACCOUNTS.map((a) => {
              const active = user?.role === a.role
              return (
                <button
                  key={a.email}
                  type="button"
                  aria-pressed={active}
                  disabled={busy !== null}
                  onClick={() => !active && switchTo(a)}
                  className={cn(
                    'inline-flex h-6 items-center gap-1.5 rounded-full border px-2.5 font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 disabled:opacity-60',
                    active ? 'border-amber-500 bg-white text-amber-950 shadow-sm' : 'border-amber-300/80 bg-amber-100/60 hover:bg-white',
                  )}
                >
                  {busy === a.email && <Loader2 className="size-3 animate-spin" aria-hidden />}
                  {a.name}
                  <span className="text-amber-700/80">· {roleLabel(a.role)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    )
  }

  if (variant === 'dock') {
    return (
      <div className={cn('rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-2', className)} role="region" aria-label="Developer role switcher">
        <p className="mb-1.5 flex items-center gap-1 px-1 text-[11px] font-bold tracking-wide text-amber-800">
          <Wrench className="size-3" aria-hidden /> DEV ROLE SWITCHER
        </p>
        <div className="grid grid-cols-2 gap-1">
          {DEV_ACCOUNTS.map((a) => {
            const active = user?.role === a.role
            return (
              <button
                key={a.email}
                type="button"
                aria-pressed={active}
                disabled={busy !== null}
                onClick={() => !active && switchTo(a)}
                title={`${a.name} · ${roleLabel(a.role)}`}
                className={cn(
                  'flex h-7 items-center justify-center gap-1 rounded-md text-[11px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-amber-500/50 disabled:opacity-60',
                  active ? 'bg-white text-amber-950 shadow-sm ring-1 ring-amber-400' : 'text-amber-900 hover:bg-white/70',
                )}
              >
                {busy === a.email ? <Loader2 className="size-3 animate-spin" aria-hidden /> : null}
                {roleLabel(a.role)}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className={cn('rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 p-4', className)} role="region" aria-label="Developer role switcher">
      <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-amber-800">
        <Wrench className="size-3.5" aria-hidden /> DEV ONLY · ONE-CLICK SIGN IN
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {DEV_ACCOUNTS.map((a) => (
          <button
            key={a.email}
            type="button"
            disabled={busy !== null}
            onClick={() => switchTo(a)}
            className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-white px-3 py-2 text-left transition-all outline-none hover:-translate-y-px hover:border-amber-400 hover:shadow-sm focus-visible:ring-3 focus-visible:ring-amber-400/40 disabled:opacity-60"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-[11px] font-bold text-amber-900">
              {busy === a.email ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : initials(a.name)}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground">{a.name}</span>
              <span className="block text-xs text-muted-foreground">{roleLabel(a.role)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}
