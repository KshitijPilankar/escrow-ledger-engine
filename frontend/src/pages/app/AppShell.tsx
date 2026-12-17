import { Suspense, useEffect, useMemo, useState } from 'react'
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  BookOpenCheck,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  UserRound,
  Wallet,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Brand } from '@/components/brand'
import { useDevSwitch, DevRoleSwitcher } from '@/components/dev-role-switcher'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { api, formatInrShort, onPendingWrites, roleLabel, type SessionUser } from '@/lib/api'
import { DEV_ACCOUNTS, useDevMode } from '@/lib/dev'
import { escrowTotals } from '@/lib/workspace'
import { initials } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useWorkspace, WorkspaceProvider } from '@/lib/workspace'
import { attentionItems } from './attention'
import { ActionsProvider, useActions } from './workspace/actions'

/* ================================================================ guard */

export default function AppShell() {
  const { user, status, recheck } = useSession()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="grid min-h-svh place-items-center">
        <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />
      </div>
    )
  }
  if (status === 'offline' && !user) {
    return (
      <div className="grid min-h-svh place-items-center p-6">
        <div className="max-w-sm text-center">
          <WifiOff className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-heading text-lg font-medium">We can’t reach the server</p>
          <p className="mt-1 text-sm text-muted-foreground">Check that the Spring Boot app is running, then try again.</p>
          <Button className="mt-4 h-9" onClick={() => void recheck()}>
            <RefreshCw aria-hidden /> Try again
          </Button>
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />

  return (
    <WorkspaceProvider key={user.id} user={user}>
      <ActionsProvider>
        <ShellLayout user={user} />
      </ActionsProvider>
    </WorkspaceProvider>
  )
}

/* ================================================================ layout */

function PendingBar() {
  const [pending, setPending] = useState(0)
  useEffect(() => onPendingWrites(setPending), [])
  if (!pending) return null
  return (
    <div className="fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden" role="progressbar" aria-label="Saving">
      <motion.div className="h-full w-1/3 bg-primary" animate={{ x: ['-100%', '300%'] }} transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }} />
    </div>
  )
}

function ShellLayout({ user }: { user: SessionUser }) {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => setDrawerOpen(false), [location.pathname])

  return (
    <div className="min-h-svh bg-background">
      <PendingBar />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r bg-sidebar lg:flex">
        <SidebarContent user={user} onOpenPalette={() => setPaletteOpen(true)} />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-white/80 px-4 backdrop-blur lg:hidden">
        <Button variant="ghost" size="icon" onClick={() => setDrawerOpen(true)} aria-label="Open menu">
          <Menu aria-hidden />
        </Button>
        <Brand to="/dashboard" />
        <Button variant="outline" size="icon" className="ml-auto" onClick={() => setPaletteOpen(true)} aria-label="Search and jump">
          <Search aria-hidden />
        </Button>
      </header>
      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-64 p-0 sm:max-w-64" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Navigation and account</SheetDescription>
          <SidebarContent user={user} onOpenPalette={() => setPaletteOpen(true)} />
        </SheetContent>
      </Sheet>

      <main className="lg:pl-60">
        <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense
            fallback={
              <div className="grid min-h-[50svh] place-items-center">
                <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </div>
      </main>

      <CommandPalette user={user} open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}

/* ================================================================ sidebar */

function WalletPill({ user }: { user: SessionUser }) {
  const { data } = useWorkspace()
  if (!data) return <div className="h-[60px] animate-pulse rounded-xl bg-muted" />
  let label = 'Wallet'
  let paise = data.wallet?.balancePaise ?? 0
  let note = 'Available balance'
  if (user.role === 'ADMIN') {
    label = 'Platform escrow'
    paise = (data.accounts ?? []).filter((a) => a.type === 'ESCROW').reduce((s, a) => s + a.balancePaise, 0)
    note = 'Held across all milestones'
  } else if (user.role === 'ARBITRATOR') {
    const queue = data.disputes ?? []
    label = 'Dispute queue'
    paise = queue.reduce((s, d) => s + d.amountPaise, 0)
    note = `${queue.length} open case${queue.length === 1 ? '' : 's'}`
  } else {
    const locked = escrowTotals(data.contracts)
    note = `${formatInrShort(locked.locked + locked.disputed)} locked in escrow`
  }
  return (
    <div className="rounded-xl border bg-gradient-to-br from-white to-accent/50 p-3">
      <p className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
        <span className="size-1.5 rounded-full bg-emerald-500" title="Live" />
      </p>
      <AnimatedInr paise={paise} className="mt-0.5 block font-heading text-lg font-medium tabular" />
      <p className="text-[11px] text-muted-foreground">{note}</p>
    </div>
  )
}

/** The five signed-in modules, in sidebar and Cmd+K order. */
export const MODULES = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, keywords: 'home dashboard kpi cashflow' },
  { to: '/contracts', label: 'Contracts', icon: FileText, keywords: 'milestones deliver approve fund' },
  { to: '/payments', label: 'Payments & Receipts', icon: Wallet, keywords: 'wallet transactions csv receipts money' },
  { to: '/disputes', label: 'Disputes', icon: Scale, keywords: 'arbitration evidence resolve queue' },
  { to: '/inspector', label: 'Ledger Inspector', icon: BookOpenCheck, keywords: 'ledger audit accounts health books' },
] as const

function useBadges(user: SessionUser) {
  const { data } = useWorkspace()
  return useMemo(() => {
    if (!data) return { action: 0, disputes: 0 }
    const action = attentionItems(user, data.contracts).filter((i) => i.to === '/contracts').length
    const disputes = data.contracts.reduce((n, c) => n + c.milestones.filter((m) => m.status === 'DISPUTED').length, 0)
    return { action, disputes }
  }, [data, user])
}

function SidebarContent({ user, onOpenPalette }: { user: SessionUser; onOpenPalette: () => void }) {
  const navigate = useNavigate()
  const badges = useBadges(user)
  const [signingOut, setSigningOut] = useState(false)
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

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

  const nav = MODULES.map((m) => ({ ...m, badge: m.to === '/contracts' ? badges.action : m.to === '/disputes' ? badges.disputes : 0 }))

  return (
    <div className="flex h-full w-full flex-col gap-4 p-3">
      <div className="px-1.5 pt-1.5">
        <Brand to="/dashboard" />
      </div>

      <button
        type="button"
        onClick={onOpenPalette}
        className="flex h-9 items-center gap-2 rounded-lg border bg-white px-2.5 text-sm text-muted-foreground shadow-xs transition-colors outline-none hover:border-primary/30 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Search className="size-4" aria-hidden />
        Search or jump…
        <kbd className="ml-auto rounded border bg-muted px-1.5 font-sans text-[10px] font-semibold">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      <nav className="space-y-0.5" aria-label="Main">
        {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  'relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive ? 'bg-white text-foreground shadow-xs ring-1 ring-border' : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <n.icon className={cn('size-4', isActive && 'text-primary')} aria-hidden />
                  {n.label}
                  {n.badge > 0 && (
                    <span className={cn('ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 tabular', n.to === '/disputes' ? 'bg-amber-100 text-amber-800' : 'bg-accent text-accent-foreground')}>
                      {n.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
        ))}
        <NavLink to="/" className="flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-sidebar-foreground/80 transition-colors hover:bg-sidebar-accent hover:text-foreground">
          <Home className="size-4" aria-hidden /> Home page
        </NavLink>
      </nav>

      <WalletPill user={user} />

      <div className="mt-auto space-y-3">
        <DevRoleSwitcher variant="dock" />
        <div className="flex items-center gap-2.5 rounded-xl border bg-white p-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-[oklch(0.5_0.19_285)] text-xs font-semibold text-white">{initials(user.fullName)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">{roleLabel(user.role)}</p>
          </div>
          <Button variant="ghost" size="icon-sm" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out">
            {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ================================================================ Cmd+K */

function CommandPalette({ user, open, onOpenChange }: { user: SessionUser; open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const { data, refresh } = useWorkspace()
  const actions = useActions()
  const dev = useDevMode()
  const { switchTo } = useDevSwitch()
  const location = useLocation()

  const run = (fn: () => void) => {
    onOpenChange(false)
    // Let the dialog close before opening another one.
    window.setTimeout(fn, 60)
  }

  const contracts = data?.contracts ?? []

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search and jump" description="Jump to a module, a contract, a milestone or a role" className="sm:max-w-xl">
      {/* This shadcn CommandDialog no longer adds the cmdk root, and cmdk parts crash without it. */}
      <Command>
        <CommandInput placeholder="Jump to a module, contract or milestone…" />
        <CommandList className="max-h-96">
          <CommandEmpty>Nothing matches. Try a contract or milestone name.</CommandEmpty>
          <CommandGroup heading="Modules">
            {MODULES.map((m) => (
              <CommandItem key={m.to} value={`module ${m.label} ${m.keywords}`} onSelect={() => run(() => navigate(m.to))}>
                <m.icon aria-hidden /> {m.label}
                {location.pathname.startsWith(m.to) && <CommandShortcut>Current</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Actions">
            {user.role === 'CLIENT' && (
              <CommandItem value="action new contract create" onSelect={() => run(() => actions.open({ kind: 'create-contract' }))}>
                <Plus aria-hidden /> New contract
              </CommandItem>
            )}
            {(user.role === 'CLIENT' || user.role === 'FREELANCER') && contracts[0] && (
              <CommandItem value="action share whatsapp invite" onSelect={() => run(() => actions.open({ kind: 'share', contract: contracts[0] }))}>
                <MessageCircle aria-hidden /> Share WhatsApp invite
              </CommandItem>
            )}
            {user.role !== 'ARBITRATOR' && (
              <CommandItem value="action receipts archive download csv" onSelect={() => run(() => navigate('/payments'))}>
                <Receipt aria-hidden /> Receipts &amp; CSV export
              </CommandItem>
            )}
            <CommandItem value="action refresh data reload" onSelect={() => run(() => void refresh())}>
              <RefreshCw aria-hidden /> Refresh data
            </CommandItem>
            <CommandItem value="action home page marketing site" onSelect={() => run(() => navigate('/'))}>
              <Home aria-hidden /> Home page
            </CommandItem>
          </CommandGroup>

          {contracts.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Contracts">
                {contracts.map((c) => (
                  <CommandItem
                    key={`c-${c.id}`}
                    value={`contract ${c.title} ${c.clientName} ${c.freelancerName} ${c.id}`}
                    onSelect={() => run(() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } }))}
                  >
                    <FileText aria-hidden />
                    <span className="truncate">{c.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.role === 'CLIENT' ? c.freelancerName : user.role === 'FREELANCER' ? c.clientName : `${c.clientName} → ${c.freelancerName}`}
                    </span>
                    <CommandShortcut>
                      <StatusPill status={c.status} className="h-5 text-[10px]" />
                    </CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
              <CommandSeparator />
              <CommandGroup heading="Milestones">
                {contracts.flatMap((c) =>
                  c.milestones.map((m) => (
                    <CommandItem
                      key={`m-${m.id}`}
                      value={`milestone ${m.title} ${c.title} ${m.id}`}
                      onSelect={() => run(() => navigate(m.status === 'DISPUTED' ? '/disputes' : '/contracts', { state: { contractId: c.id, milestoneId: m.id, at: Date.now() } }))}
                    >
                      <span className="grid size-4 place-items-center rounded bg-muted text-[10px] font-semibold">{m.seq}</span>
                      <span className="truncate">{m.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{c.title}</span>
                      <CommandShortcut>
                        <StatusPill status={m.status} className="h-5 text-[10px]" />
                      </CommandShortcut>
                    </CommandItem>
                  )),
                )}
              </CommandGroup>
            </>
          )}

          {dev && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Dev · switch role">
                {DEV_ACCOUNTS.map((a) => (
                  <CommandItem key={a.email} value={`switch role ${a.name} ${roleLabel(a.role)}`} disabled={a.role === user.role} onSelect={() => run(() => void switchTo(a))}>
                    <UserRound aria-hidden /> {a.name}
                    <span className="text-xs text-muted-foreground">{roleLabel(a.role)}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}
