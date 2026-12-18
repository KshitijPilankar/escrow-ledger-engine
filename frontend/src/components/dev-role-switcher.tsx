import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, ChevronsUpDown, Loader2, Wrench } from 'lucide-react'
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
      // Stay on the same module when switching inside the app; marketing pages go to the overview.
      const module = APP_MODULE_PATHS.find((p) => location.pathname.startsWith(p))
      if (module) navigate(module, { replace: true })
      else navigate('/dashboard')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not switch role. Try again.')
    } finally {
      setBusy(null)
    }
  }

  return { switchTo, busy }
}

const APP_MODULE_PATHS = ['/dashboard', '/contracts', '/payments', '/disputes', '/inspector', '/settings'] as const

type Variant = 'bar' | 'pills' | 'dock' | 'menu'

export function DevRoleSwitcher({ variant = 'pills', className, tone = 'light' }: { variant?: Variant; className?: string; tone?: 'light' | 'dark' }) {
  const dev = useDevMode()
  const { user } = useSession()
  const { switchTo, busy } = useDevSwitch()
  if (!dev) return null

  if (variant === 'menu') return <DevRoleMenu tone={tone} className={className} />

  if (variant === 'bar') {
    return (
      <div className={cn('border-b border-amber-200/70 bg-amber-50/90 text-amber-900', className)} role="region" aria-label="Developer role switcher">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-1.5 text-xs sm:px-6">
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-200/70 px-1.5 py-0.5 font-semibold tracking-wide">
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

  if (variant === 'dock') return <DevRoleMenu tone={tone} placement="up" className={className} />

  return (
    <div className={cn('rounded-2xl border border-dashed border-amber-300 bg-amber-50/60 p-4', className)} role="region" aria-label="Developer role switcher">
      <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-amber-800">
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
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-amber-100 text-[11px] font-semibold text-amber-900">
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

/** Small mono tag that marks dev-only controls without shouting. */
function DevTag({ tone }: { tone: 'light' | 'dark' }) {
  return (
    <span
      className={cn(
        'inline-flex h-[18px] shrink-0 items-center rounded px-1 font-mono text-[10px] font-semibold tracking-[0.08em]',
        tone === 'dark' ? 'bg-white/10 text-mist-2' : 'bg-foreground/[0.07] text-muted-foreground dark:bg-white/10',
      )}
    >
      DEV
    </span>
  )
}

/**
 * Role switcher as a pill with a popover of the seeded roles. `down` sits in the marketing header;
 * `up` is docked full-width above the profile in the workspace sidebar.
 */
function DevRoleMenu({ tone, className, placement = 'down' }: { tone: 'light' | 'dark'; className?: string; placement?: 'down' | 'up' }) {
  const { user } = useSession()
  const { switchTo, busy } = useDevSwitch()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const docked = placement === 'up'

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className={cn('relative', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Developer role switcher. ${user ? `Viewing as ${roleLabel(user.role)}` : 'Sign in as a seeded role'}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'inline-flex items-center gap-2 border text-[13px] font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
          docked ? 'h-9 w-full rounded-lg px-2 text-left' : 'h-8 rounded-full px-2',
          tone === 'dark' ? 'border-white/12 text-mist-2 hover:bg-white/[0.06] hover:text-mist' : 'border-border bg-card text-foreground/80 hover:bg-muted hover:text-foreground dark:bg-transparent dark:hover:bg-white/[0.05]',
        )}
      >
        <DevTag tone={tone} />
        <span className={cn('truncate', docked && 'flex-1')}>
          {docked && <span className="text-muted-foreground">Viewing as </span>}
          {user ? roleLabel(user.role) : 'Sign in as'}
        </span>
        {busy ? (
          <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
        ) : docked ? (
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" aria-hidden />
        ) : (
          <ChevronDown className={cn('size-3.5 shrink-0 opacity-70 transition-transform', open && 'rotate-180')} aria-hidden />
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Developer role switcher"
            initial={{ opacity: 0, y: docked ? 4 : -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: docked ? 4 : -4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'absolute z-50 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-xl',
              docked ? 'inset-x-0 bottom-full mb-2 origin-bottom' : 'right-0 mt-2 w-64 origin-top-right',
            )}
          >
            <p className="flex items-center gap-1.5 px-2 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">
              <DevTag tone="light" /> Switch role · seeded accounts
            </p>
            {DEV_ACCOUNTS.map((a) => {
              const active = user?.role === a.role
              return (
                <button
                  key={a.email}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  disabled={busy !== null}
                  onClick={() => {
                    setOpen(false)
                    if (!active) void switchTo(a)
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted disabled:opacity-60"
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-[10px] font-semibold text-foreground/80 ring-1 ring-border">{initials(a.name)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{a.name}</span>
                    <span className="block text-xs text-muted-foreground">{roleLabel(a.role)}</span>
                  </span>
                  {active && <Check className="size-4 text-primary" aria-hidden />}
                </button>
              )
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
