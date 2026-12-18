import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LayoutGroup, motion } from 'framer-motion'
import { ArrowRight, BookOpenCheck, Check, Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { useDevSwitch } from '@/components/dev-role-switcher'
import { Button } from '@/components/ui/button'
import { api, formatInr, roleLabel, type SessionUser } from '@/lib/api'
import { DEV_ACCOUNTS, useDevMode } from '@/lib/dev'
import { initials } from '@/lib/domain'
import { GLIDE } from '@/lib/motion'
import { useSession } from '@/lib/session-context'
import { useTheme, type Theme } from '@/lib/theme'
import { PageHeader } from './page-header'

/* ================================================================ building blocks */

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 id={id} className="text-base font-medium">
          {title}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-all">{children}</dd>
    </div>
  )
}

/* ================================================================ appearance */

const THEMES: { key: Theme; name: string; note: string; canvas: string; surface: string; line: string; ink: string; inkSoft: string }[] = [
  { key: 'dark', name: 'Obsidian Dark', note: 'Default · matches the site', canvas: '#111116', surface: '#181820', line: 'rgba(255,255,255,0.08)', ink: '#ededf3', inkSoft: '#a1a1b0' },
  { key: 'light', name: 'Alabaster Light', note: 'Warm paper for daylight', canvas: '#f7f6f3', surface: '#ffffff', line: '#e6e4df', ink: '#1f1e1a', inkSoft: '#6b6a63' },
]

/** A miniature of the workspace drawn in the theme's own colours. */
function ThemePreview({ t }: { t: (typeof THEMES)[number] }) {
  return (
    <div className="flex h-24 overflow-hidden rounded-lg" style={{ background: t.canvas, boxShadow: `inset 0 0 0 1px ${t.line}` }} aria-hidden>
      <div className="w-1/4 space-y-1.5 p-2" style={{ borderRight: `1px solid ${t.line}` }}>
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: t.inkSoft, opacity: 0.5 }} />
        <div className="h-3 rounded" style={{ background: t.surface, boxShadow: `inset 0 0 0 1px ${t.line}` }} />
        <div className="h-1.5 w-2/3 rounded-full" style={{ background: t.inkSoft, opacity: 0.35 }} />
        <div className="h-1.5 w-1/2 rounded-full" style={{ background: t.inkSoft, opacity: 0.35 }} />
      </div>
      <div className="flex-1 space-y-2 p-2.5">
        <div className="h-2 w-1/2 rounded-full" style={{ background: t.ink, opacity: 0.85 }} />
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-7 rounded" style={{ background: t.surface, boxShadow: `inset 0 0 0 1px ${t.line}` }} />
          ))}
        </div>
        <div className="relative h-7 overflow-hidden rounded" style={{ background: t.surface, boxShadow: `inset 0 0 0 1px ${t.line}` }}>
          <svg viewBox="0 0 100 28" preserveAspectRatio="none" className="absolute inset-0 size-full">
            <path d="M0 22 L18 18 L36 20 L54 11 L72 13 L100 5" fill="none" stroke="#6366f1" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>
      </div>
    </div>
  )
}

function Appearance() {
  const { theme, setTheme } = useTheme()
  return (
    <LayoutGroup id="settings-theme">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Workspace theme">
        {THEMES.map((t) => {
          const active = theme === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(t.key)}
              className="relative rounded-xl border bg-card p-3 text-left transition-colors outline-none hover:border-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {active && <motion.span layoutId="theme-ring" transition={GLIDE} className="pointer-events-none absolute -inset-px rounded-xl ring-2 ring-primary" aria-hidden />}
              <ThemePreview t={t} />
              <span className="mt-3 flex items-center justify-between gap-2">
                <span>
                  <span className="block text-sm font-medium">{t.name}</span>
                  <span className="block text-xs text-muted-foreground">{t.note}</span>
                </span>
                <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border transition-colors', active ? 'border-primary bg-primary text-primary-foreground' : 'border-input')}>
                  {active && <Check className="size-3" aria-hidden />}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Saved on this device and applied in every open tab. Also in the top bar and in search (⌘K or Ctrl K).</p>
    </LayoutGroup>
  )
}

/* ================================================================ regional */

function LocalClock({ zone }: { zone: string }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  const fmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: zone })
  return <span className="tabular">{fmt.format(now)}</span>
}

function Regional() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time'
  return (
    <dl className="divide-y rounded-xl border bg-card px-4">
      <Row label="Currency">INR · ₹ (whole paise, no floating point)</Row>
      <Row label="Number format">
        <span className="tabular">{formatInr(1_23_45_678_00)}</span>
      </Row>
      <Row label="Time zone">{zone} · Local time</Row>
      <Row label="Right now">
        <LocalClock zone={zone} />
      </Row>
    </dl>
  )
}

/* ================================================================ dev */

function DevControls({ user }: { user: SessionUser }) {
  const { switchTo, busy } = useDevSwitch()
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        {DEV_ACCOUNTS.map((a) => {
          const active = user.role === a.role
          return (
            <li key={a.email}>
              <button
                type="button"
                aria-pressed={active}
                disabled={busy !== null || active}
                onClick={() => void switchTo(a)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default',
                  active ? 'border-primary/50' : 'hover:border-foreground/15',
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold ring-1 ring-border">
                  {busy === a.email ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : initials(a.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{a.name}</span>
                  <span className="block text-xs text-muted-foreground">{roleLabel(a.role)}</span>
                </span>
                {active && <span className="text-xs font-medium text-primary dark:text-[#a5b0ff]">Current</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <Link to="/inspector" className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground/85 transition-colors hover:text-foreground">
        <BookOpenCheck className="size-4" aria-hidden /> Open the Ledger Inspector <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  )
}

/* ================================================================ page */

export default function SettingsPage() {
  const { user } = useSession() as { user: SessionUser }
  const dev = useDevMode()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      await api.auth.logout()
      toast.success('Signed out')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out. Try again.')
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Account & workspace" title="Settings" />

      <div className="rounded-2xl border bg-card p-5 shadow-xs sm:p-8">
        <Section id="profile-title" title="Profile" description="From your account. Names and emails are set at sign-up.">
          <div className="flex items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-[oklch(0.5_0.19_285)] text-sm font-semibold text-white">{initials(user.fullName)}</span>
            <div className="min-w-0">
              <p className="truncate text-lg font-medium">{user.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <dl className="mt-4 divide-y rounded-xl border px-4">
            <Row label="Role">{roleLabel(user.role)}</Row>
            <Row label="Member ID">
              <span className="font-mono text-[13px]">#{user.id}</span>
            </Row>
          </dl>
        </Section>

        <Section id="appearance-title" title="Appearance" description="Obsidian Dark is the default. Both themes keep WCAG AA contrast.">
          <Appearance />
        </Section>

        <Section id="regional-title" title="Currency & time" description="How amounts and dates are shown across the workspace.">
          <Regional />
        </Section>

        {dev && (
          <Section id="dev-title" title="Developer mode" description="Shown only while the server runs the dev profile. Switch to a seeded role in one click.">
            <DevControls user={user} />
          </Section>
        )}

        <Section id="session-title" title="Session" description="Signing out ends this session in every tab.">
          <Button variant="outline" className="h-9 rounded-full" onClick={() => void signOut()} disabled={signingOut}>
            {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />} Sign out
          </Button>
        </Section>
      </div>
    </div>
  )
}
