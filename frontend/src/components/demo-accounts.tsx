import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { api, roleLabel } from '@/lib/api'
import { DEV_ACCOUNTS, useDevMode, type DevAccount } from '@/lib/dev'
import { initials } from '@/lib/domain'

/**
 * One-click sign-in to the seeded demo accounts. The only role switcher in the app: it lives on the
 * sign-in page and renders only while the server runs the dev profile. The page itself moves on once
 * the session changes.
 */
export function DemoAccounts({ className }: { className?: string }) {
  const dev = useDevMode({ probe: true })
  const [busy, setBusy] = useState<string | null>(null)
  if (!dev) return null

  async function signIn(account: DevAccount) {
    setBusy(account.email)
    try {
      const user = await api.auth.login(account.email, account.password)
      toast.success(`Signed in as ${user.fullName}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign in. Try again.', { duration: 6000 })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className={className} aria-labelledby="demo-accounts-title">
      <div className="rounded-2xl border bg-card/70 p-4">
        <h2 id="demo-accounts-title" className="text-sm font-medium">
          Explore with a demo account
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Pick a person to see the workspace from their side.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {DEV_ACCOUNTS.map((a) => (
            <button
              key={a.email}
              type="button"
              disabled={busy !== null}
              onClick={() => void signIn(a)}
              className="flex min-h-12 items-center gap-2 rounded-xl border bg-card px-2.5 py-2 sm:gap-2.5 text-left transition-colors outline-none hover:border-foreground/20 hover:bg-muted/40 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
            >
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-[10px] sm:size-7 sm:text-xs font-medium text-muted-foreground" aria-hidden>
                {busy === a.email ? <Loader2 className="size-3.5 animate-spin" /> : initials(a.name)}
              </span>
              <span className="min-w-0">
                <span className="block text-sm leading-tight font-medium">{a.name}</span>
                <span className="block text-xs text-muted-foreground">{roleLabel(a.role)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
