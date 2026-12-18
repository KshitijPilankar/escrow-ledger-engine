import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import {
  ArrowUpLeft,
  BookOpenCheck,
  FileText,
  Home,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  Settings2,
  Sun,
  UserRound,
  Wallet,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { AnimatedInr } from '@/components/animated-inr'
import { Brand, BrandMark } from '@/components/brand'
import { useDevSwitch, DevRoleSwitcher } from '@/components/dev-role-switcher'
import { StatusPill } from '@/components/status-pill'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { api, formatInrShort, onPendingWrites, roleLabel, type SessionUser } from '@/lib/api'
import { DEV_ACCOUNTS, useDevMode } from '@/lib/dev'
import { escrowTotals } from '@/lib/workspace'
import { initials } from '@/lib/domain'
import { GLIDE, PAGE } from '@/lib/motion'
import { useSession } from '@/lib/session-context'
import { useTheme, useWorkspaceTheme } from '@/lib/theme'
import { useWorkspace, WorkspaceProvider } from '@/lib/workspace'
import { attentionItems } from './attention'
import { ActionsProvider, useActions } from './workspace/actions'

/* ================================================================ guard */

export default function AppShell() {
  const { user, status, recheck } = useSession()
  const location = useLocation()
  useWorkspaceTheme()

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
  // Captured at render so the outgoing page keeps its own content while it fades out.
  const outlet = useOutlet()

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
    <div className="min-h-svh bg-background text-foreground">
      <PendingBar />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-sidebar-border bg-sidebar lg:flex">
        <SidebarContent user={user} group="aside" />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0 sm:max-w-64" showCloseButton={false}>
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Navigation and account</SheetDescription>
          <SidebarContent user={user} group="drawer" />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-60">
        <TopBar user={user} onOpenMenu={() => setDrawerOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
        <main className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense
            fallback={
              <div className="grid min-h-[50svh] place-items-center">
                <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />
              </div>
            }
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={location.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={PAGE}>
                {outlet}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>

      <CommandPalette user={user} open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}

/* ================================================================ top utility bar */

function IconAction({ label, onClick, disabled, children, className }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className={cn('size-9 rounded-full text-muted-foreground hover:text-foreground', className)} onClick={onClick} disabled={disabled} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const next = theme === 'dark' ? 'Light' : 'Dark'
  return (
    <IconAction label={`Switch to ${next} theme`} onClick={toggle}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ opacity: 0, rotate: -45, scale: 0.8 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 45, scale: 0.8 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="grid place-items-center"
        >
          {theme === 'dark' ? <Moon className="size-4" aria-hidden /> : <Sun className="size-4" aria-hidden />}
        </motion.span>
      </AnimatePresence>
    </IconAction>
  )
}

/** The one solid accent on each page: the role's main job. */
function PrimaryAction({ user }: { user: SessionUser }) {
  const { open } = useActions()
  const { data } = useWorkspace()
  const cls = 'h-9 rounded-full px-3 sm:px-4'
  switch (user.role) {
    case 'CLIENT':
      return (
        <Button className={cls} onClick={() => open({ kind: 'create-contract' })} aria-label="New contract">
          <Plus aria-hidden /> <span className="hidden sm:inline">New contract</span>
        </Button>
      )
    case 'FREELANCER':
      return (
        <Button asChild className={cls}>
          <Link to="/contracts" aria-label="My contracts">
            <FileText aria-hidden /> <span className="hidden sm:inline">My contracts</span>
          </Link>
        </Button>
      )
    case 'ARBITRATOR': {
      const n = data?.disputes?.length ?? 0
      return (
        <Button asChild className={cls}>
          <Link to="/disputes" aria-label={`Decision queue, ${n} open`}>
            <Scale aria-hidden /> <span className="hidden sm:inline">Decision queue</span>
            <span className="rounded-full bg-white/20 px-1.5 text-[11px] leading-4 tabular">{n}</span>
          </Link>
        </Button>
      )
    }
    case 'ADMIN':
      return (
        <Button asChild className={cls}>
          <Link to="/inspector" aria-label="Ledger health">
            <BookOpenCheck aria-hidden /> <span className="hidden sm:inline">Ledger health</span>
          </Link>
        </Button>
      )
  }
}

function TopBar({ user, onOpenMenu, onOpenPalette }: { user: SessionUser; onOpenMenu: () => void; onOpenPalette: () => void }) {
  const { data, refresh, refreshing } = useWorkspace()
  const { open } = useActions()
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  const latest = data?.contracts[0] ?? null
  const canInvite = user.role === 'CLIENT' || user.role === 'FREELANCER'

  return (
    <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Button variant="ghost" size="icon" className="-ml-2 size-9 lg:hidden" onClick={onOpenMenu} aria-label="Open menu">
          <Menu aria-hidden />
        </Button>
        <Link to="/dashboard" aria-label="Overview" className="mr-1 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden">
          <BrandMark />
        </Link>

        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Search for anything"
          className="group ml-auto flex size-9 items-center justify-center gap-2 rounded-full text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 sm:ml-0 sm:h-9 sm:w-full sm:max-w-[22rem] sm:justify-start sm:border sm:bg-card sm:px-3.5 sm:hover:border-foreground/15 dark:sm:bg-white/[0.03]"
        >
          <Search className="size-4 shrink-0" aria-hidden />
          <span className="hidden sm:inline">Search for anything</span>
          <kbd className="ml-auto hidden rounded border bg-muted px-1.5 font-sans text-[10px] font-semibold text-muted-foreground sm:inline">{isMac ? '⌘K' : 'Ctrl K'}</kbd>
        </button>

        <div className="flex items-center gap-0.5 sm:ml-auto">
          <IconAction label={refreshing ? 'Refreshing…' : 'Refresh data'} onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden />
          </IconAction>
          {canInvite && (
            <IconAction
              label={latest ? `WhatsApp invite · ${latest.title}` : 'WhatsApp invite (create a contract first)'}
              onClick={() => latest && open({ kind: 'share', contract: latest })}
              disabled={!latest}
              className="hidden sm:inline-flex"
            >
              <MessageCircle className="size-4" aria-hidden />
            </IconAction>
          )}
          <ThemeToggle />
        </div>
        <span className="mx-1 hidden h-5 w-px bg-border sm:block" aria-hidden />
        <PrimaryAction user={user} />
      </div>
    </header>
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
    <div className="rounded-xl border bg-card p-3 dark:bg-white/[0.03]">
      <p className="flex items-center justify-between text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
        {label}
        <span className="size-1.5 rounded-full bg-emerald-500" title="Live" />
      </p>
      <AnimatedInr paise={paise} className="mt-0.5 block font-heading text-lg font-medium tabular" />
      <p className="text-[11px] text-muted-foreground">{note}</p>
    </div>
  )
}

/** The six signed-in modules, in sidebar and Cmd+K order. */
export const MODULES = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, keywords: 'home dashboard kpi cashflow' },
  { to: '/contracts', label: 'Contracts', icon: FileText, keywords: 'milestones deliver approve fund' },
  { to: '/payments', label: 'Payments & Receipts', icon: Wallet, keywords: 'wallet transactions csv receipts money' },
  { to: '/disputes', label: 'Disputes', icon: Scale, keywords: 'arbitration evidence resolve queue' },
  { to: '/inspector', label: 'Ledger Inspector', icon: BookOpenCheck, keywords: 'ledger audit accounts health books activity' },
  { to: '/settings', label: 'Settings', icon: Settings2, keywords: 'preferences theme dark light profile account sign out' },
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

function SidebarContent({ user, group }: { user: SessionUser; group: 'aside' | 'drawer' }) {
  const navigate = useNavigate()
  const badges = useBadges(user)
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

  const nav = MODULES.map((m) => ({ ...m, badge: m.to === '/contracts' ? badges.action : m.to === '/disputes' ? badges.disputes : 0 }))

  return (
    <div className="flex h-full w-full flex-col gap-5 p-3">
      <div className="flex h-8 items-center px-1.5 pt-1">
        <Brand to="/dashboard" />
      </div>

      {/* Each sidebar instance (desktop aside, mobile drawer) glides its own highlight. */}
      <LayoutGroup id={`sidebar-${group}`}>
        <nav className="space-y-0.5" aria-label="Main">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  'relative flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive ? 'text-foreground' : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active"
                      transition={GLIDE}
                      className="absolute inset-0 rounded-lg bg-card shadow-xs ring-1 ring-border dark:bg-white/[0.07] dark:shadow-none dark:ring-white/[0.06]"
                      aria-hidden
                    />
                  )}
                  <n.icon className={cn('relative size-4 transition-colors', isActive && 'text-primary dark:text-[#a5b0ff]')} aria-hidden />
                  <span className="relative">{n.label}</span>
                  {n.badge > 0 && (
                    <span className={cn('relative ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 tabular', n.to === '/disputes' ? 'bg-amber-100 text-amber-800' : 'bg-accent text-accent-foreground')}>
                      {n.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </LayoutGroup>

      <WalletPill user={user} />

      <div className="mt-auto space-y-2">
        <Link to="/" className="flex h-8 items-center gap-2 rounded-lg px-2.5 text-[13px] text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowUpLeft className="size-3.5" aria-hidden /> Home page
        </Link>
        <DevRoleSwitcher variant="dock" />
        <div className="flex items-center gap-2.5 rounded-xl border bg-card p-2 dark:bg-white/[0.03]">
          <Link to="/settings" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50" title="Settings">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-primary to-[oklch(0.5_0.19_285)] text-[11px] font-semibold text-white">{initials(user.fullName)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{user.fullName}</span>
              <span className="block truncate text-xs text-muted-foreground">{roleLabel(user.role)}</span>
            </span>
          </Link>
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
  const { theme, toggle } = useTheme()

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
            <CommandItem value="action theme appearance dark light mode toggle" onSelect={() => run(toggle)}>
              {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />} Switch to {theme === 'dark' ? 'Alabaster Light' : 'Obsidian Dark'}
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
