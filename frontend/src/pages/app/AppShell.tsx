import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useMatch, useNavigate } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpLeft,
  Bell,
  BookOpenCheck,
  CircleHelp,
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
  Wallet,
  WifiOff,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Brand, BrandMark } from '@/components/brand'
import { WorkspacePageSkeleton, WorkspaceSkeleton } from '@/components/page-skeleton'
import { StatusPill } from '@/components/status-pill'
import { TourProvider, useTour } from '@/components/tour/TourProvider'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator, CommandShortcut } from '@/components/ui/command'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { api, onPendingWrites, roleLabel, type SessionUser, type UserRole } from '@/lib/api'
import { displayName, initials } from '@/lib/domain'
import { GLIDE } from '@/lib/motion'
import { paletteFilter, paletteValue } from '@/lib/palette-filter'
import { useSession } from '@/lib/session-context'
import { useTheme, useWorkspaceTheme } from '@/lib/theme'
import { useWorkspace, WorkspaceProvider } from '@/lib/workspace'
import { attentionItems, upcomingEvents } from './attention'
import { RolePicker } from './RolePicker'
import { useProfileName } from './settings/model'
import { CTA, STROKE, TONE_DOT } from './shell-kit'
import { ActionsProvider, useActions } from './workspace/actions'

/* ================================================================ guard */

export default function AppShell() {
  const { user, status, recheck } = useSession()
  const location = useLocation()
  const onboarding = useMatch('/onboarding') !== null
  useWorkspaceTheme()

  if (status === 'loading') return <WorkspaceSkeleton path={location.pathname} />
  if (status === 'offline' && !user) {
    return (
      <div className="grid min-h-svh place-items-center p-6">
        <div className="max-w-sm text-center">
          <WifiOff className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 font-heading text-lg font-medium">We can’t reach the server</p>
          <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button className="mt-4 h-9" onClick={() => void recheck()}>
            <RefreshCw aria-hidden /> Try again
          </Button>
        </div>
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // A new Google account picks its role before anything else opens. Once it has, this also moves it on.
  if (user.needsRoleSelection) return onboarding ? <RolePicker user={user} /> : <Navigate to="/onboarding" replace />
  if (onboarding) return <Navigate to="/dashboard" replace />

  return (
    <WorkspaceProvider key={user.id} user={user}>
      <ActionsProvider>
        <TourProvider user={user}>
          <ShellLayout user={user} />
        </TourProvider>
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
  // Braces matter: newer browsers return a promise from scrollTo, and React would take it for a cleanup function.
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="min-h-svh bg-background text-foreground dark:bg-[#0B0B0F]">
      <PendingBar />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-sidebar-border bg-sidebar lg:flex dark:border-white/[0.08] dark:bg-[#0B0B0F]">
        <SidebarContent user={user} group="aside" />
      </aside>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-64 border-sidebar-border bg-sidebar p-0 sm:max-w-64 dark:border-white/[0.08] dark:bg-[#0B0B0F]"
          showCloseButton={false}
          // Radix skips links when it picks the first focus, which would land on Sign out. Start on the current page instead.
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            const nav = document.querySelector('[data-slot="sheet-content"] nav')
            ;(nav?.querySelector<HTMLElement>('a[aria-current="page"]') ?? nav?.querySelector<HTMLElement>('a'))?.focus()
          }}
        >
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Navigation and account</SheetDescription>
          <SidebarContent user={user} group="drawer" />
        </SheetContent>
      </Sheet>

      <div className="lg:pl-60">
        <TopBar user={user} onOpenMenu={() => setDrawerOpen(true)} onOpenPalette={() => setPaletteOpen(true)} />
        <main className="mx-auto max-w-[1240px] px-4 pt-6 pb-16 sm:px-6 lg:px-8 lg:pt-8">
          {/* No fade and no key: pages swap in one frame, and the current one stays up while the next one loads. */}
          <Suspense fallback={<WorkspacePageSkeleton path={location.pathname} />}>
            <Outlet />
          </Suspense>
        </main>
      </div>

      <CommandPalette user={user} open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  )
}

/* ================================================================ top utility bar */

const ICON_BUTTON = 'size-9 rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-white/[0.05]'

function IconAction({ label, onClick, disabled, children, className }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className={cn(ICON_BUTTON, className)} onClick={onClick} disabled={disabled} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

function ThemeToggle() {
  const { theme, toggle } = useTheme()
  const next = theme === 'dark' ? 'Alabaster Light' : 'Obsidian Dark'
  return (
    <IconAction label={`Switch to ${next}`} onClick={toggle}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          initial={{ opacity: 0, rotate: -45, scale: 0.8 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 45, scale: 0.8 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="grid place-items-center"
        >
          {theme === 'dark' ? <Moon className="size-4" strokeWidth={STROKE} aria-hidden /> : <Sun className="size-4" strokeWidth={STROKE} aria-hidden />}
        </motion.span>
      </AnimatePresence>
    </IconAction>
  )
}


const chipDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })

function TourButton() {
  const { available, start } = useTour()
  if (!available) return null
  return (
    <IconAction label="Replay guided tour" onClick={start}>
      <CircleHelp className="size-4" strokeWidth={STROKE} aria-hidden />
    </IconAction>
  )
}

/** What is waiting on the signed-in user, from the same list as Overview's "Needs your action". */
function NotificationsBell({ user }: { user: SessionUser }) {
  const { data } = useWorkspace()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const items = useMemo(() => (data ? attentionItems(user, data.contracts) : []), [data, user])
  const label = items.length ? `Notifications, ${items.length} waiting on you` : 'Notifications'
  // The next dated event that is not already listed above, so off-dashboard pages hear about it too.
  const next = useMemo(() => {
    const listed = new Set(items.map((it) => it.milestone?.id))
    return data ? upcomingEvents(user, data.contracts).find((e) => e.at && !listed.has(e.milestoneId)) : undefined
  }, [data, items, user])

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon" className={cn(ICON_BUTTON, 'relative')} aria-label={label}>
              <Bell className="size-4" strokeWidth={STROKE} aria-hidden />
              {items.length > 0 && <span className="absolute top-2 right-2 size-1.5 rounded-full bg-indigo-500" aria-hidden />}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>Notifications</TooltipContent>
      </Tooltip>
      <PopoverContent align="end" sideOffset={8} className="w-[min(22rem,calc(100vw-2rem))] gap-0 rounded-xl p-0 dark:bg-[#101015] dark:ring-white/[0.08]">
        <div className="flex items-baseline justify-between border-b px-4 py-3">
          <p className="text-sm font-medium">Notifications</p>
          <p className="text-xs text-muted-foreground tabular">{items.length ? `${items.length} waiting` : 'All clear'}</p>
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">Nothing needs your action right now.</p>
        ) : (
          <ul className="max-h-80 overflow-y-auto p-1.5">
            {items.slice(0, 8).map((it) => (
              <li key={it.key}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })
                  }}
                  className="flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors outline-none hover:bg-muted focus-visible:bg-muted dark:hover:bg-white/[0.04] dark:focus-visible:bg-white/[0.04]"
                >
                  <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', TONE_DOT[it.tone])} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-sm font-medium">{it.verb}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular">{it.detail}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">{it.milestone ? `${it.milestone.title} · ${it.contract.title}` : it.contract.title}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {next?.at && (
          <button
            type="button"
            onClick={() => {
              setOpen(false)
              navigate('/contracts', { state: { contractId: next.contractId, milestoneId: next.milestoneId, at: Date.now() } })
            }}
            className="flex w-full items-baseline gap-3 border-t px-4 py-2.5 text-left text-xs transition-colors outline-none hover:bg-muted focus-visible:bg-muted dark:hover:bg-white/[0.04] dark:focus-visible:bg-white/[0.04]"
          >
            <span className="shrink-0 font-medium">Upcoming</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{next.title}</span>
            <span className="shrink-0 text-muted-foreground tabular">{chipDate.format(next.at)}</span>
          </button>
        )}
        <Link
          to="/contracts"
          onClick={() => setOpen(false)}
          className="group flex items-center justify-between border-t px-4 py-2.5 text-xs text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:text-foreground"
        >
          Open contracts <ArrowRight className="size-3.5 transition-[translate] group-hover:translate-x-0.5" strokeWidth={STROKE} aria-hidden />
        </Link>
      </PopoverContent>
    </Popover>
  )
}

/** The one solid accent on each page: the role's main job. */
function PrimaryAction({ user }: { user: SessionUser }) {
  const { open } = useActions()
  const { data } = useWorkspace()
  const cls = cn(CTA, 'px-2.5 sm:px-3.5')
  switch (user.role) {
    case 'CLIENT':
      return (
        <Button data-tour="primary-action" className={cls} onClick={() => open({ kind: 'create-contract' })} aria-label="New contract">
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
          <Link data-tour="primary-action" to="/disputes" aria-label={n > 0 ? `Decision queue, ${n} open` : 'Decision queue'}>
            <Scale aria-hidden /> <span className="hidden sm:inline">Decision queue</span>
            {n > 0 && <span className="text-white/70 tabular">{n}</span>}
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
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

  return (
    <header className="sticky top-0 z-20 border-b bg-background dark:border-white/[0.08] dark:bg-[#0B0B0F]">
      <div className="mx-auto flex h-14 max-w-[1240px] items-center gap-2 px-4 sm:px-6 lg:px-8">
        <Button variant="ghost" size="icon" className={cn(ICON_BUTTON, '-ml-2 lg:hidden')} onClick={onOpenMenu} aria-label="Open menu">
          <Menu className="size-4" strokeWidth={STROKE} aria-hidden />
        </Button>
        <Link to="/dashboard" aria-label="Overview" className="mr-1 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden">
          <BrandMark />
        </Link>

        <button
          type="button"
          onClick={onOpenPalette}
          data-tour="search"
          aria-label="Search for anything"
          aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}
          className={cn(
            'ml-auto flex size-9 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
            'sm:ml-0 sm:h-9 sm:w-full sm:max-w-[20rem] sm:justify-start sm:border sm:bg-card sm:px-3 sm:hover:border-foreground/20',
            'dark:sm:border-white/[0.08] dark:sm:bg-white/[0.02] dark:sm:hover:border-white/[0.16]',
          )}
        >
          <Search className="size-4 shrink-0" strokeWidth={STROKE} aria-hidden />
          <span className="hidden sm:inline">Search for anything</span>
          <kbd className="ml-auto hidden rounded-[5px] border px-1.5 py-px font-mono text-[11px] leading-4 text-muted-foreground sm:inline dark:border-white/[0.1]">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>

        <div className="flex items-center gap-0.5 sm:ml-auto">
          <TourButton />
          <ThemeToggle />
          <NotificationsBell user={user} />
        </div>
        <span className="mx-1.5 hidden h-5 w-px bg-border sm:block dark:bg-white/[0.08]" aria-hidden />
        <PrimaryAction user={user} />
      </div>
    </header>
  )
}

/* ================================================================ sidebar */

interface Module {
  to: string
  label: string
  icon: typeof Wallet
  keywords: string
  hiddenFrom?: UserRole
}

/**
 * The signed-in modules, in sidebar and Cmd+K order. Arbitrators hold no money and the ledger API is
 * closed to them, so those two modules stay off their menus (a direct link still explains why).
 */
const MODULES: Module[] = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, keywords: 'home dashboard kpi cashflow' },
  { to: '/contracts', label: 'Contracts', icon: FileText, keywords: 'milestones deliver approve fund' },
  { to: '/payments', label: 'Payments & Receipts', icon: Wallet, keywords: 'wallet transactions csv receipts money', hiddenFrom: 'ARBITRATOR' },
  { to: '/disputes', label: 'Disputes', icon: Scale, keywords: 'arbitration evidence resolve queue' },
  { to: '/inspector', label: 'Ledger Inspector', icon: BookOpenCheck, keywords: 'ledger audit accounts health books activity money trail', hiddenFrom: 'ARBITRATOR' },
  { to: '/settings', label: 'Settings', icon: Settings2, keywords: 'preferences theme dark light profile account sign out' },
]

const modulesFor = (role: UserRole) => MODULES.filter((m) => m.hiddenFrom !== role)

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
      toast.error(err instanceof Error ? err.message : 'Could not sign out. Try again.', { duration: 6000 })
    } finally {
      setSigningOut(false)
    }
  }

  const nav = modulesFor(user.role).map((m) => ({ ...m, badge: m.to === '/contracts' ? badges.action : m.to === '/disputes' ? badges.disputes : 0 }))
  const name = displayName(useProfileName(user.id, user.fullName))

  return (
    <div className="flex h-full w-full flex-col">
      {/* Same height and hairline as the top bar, so the two read as one frame. */}
      <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4 dark:border-white/[0.08]">
        <Brand to="/dashboard" />
      </div>

      {/* Each sidebar instance (desktop aside, mobile drawer) glides its own highlight. */}
      <LayoutGroup id={`sidebar-${group}`}>
        <nav className="flex-1 space-y-px overflow-y-auto p-3" aria-label="Main">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              data-tour={`nav-${n.to.slice(1)}`}
              className={({ isActive }) =>
                cn(
                  'relative flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  isActive ? 'font-medium text-foreground' : 'text-muted-foreground hover:bg-sidebar-accent hover:text-foreground',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="sidebar-active" transition={GLIDE} className="absolute inset-0 rounded-md bg-sidebar-accent dark:bg-white/[0.05]" aria-hidden>
                      <span className="absolute top-2 bottom-2 -left-3 w-0.5 rounded-r-full bg-indigo-500" />
                    </motion.span>
                  )}
                  <n.icon className={cn('relative size-4 shrink-0', isActive ? 'text-foreground' : 'text-zinc-500')} strokeWidth={STROKE} aria-hidden />
                  <span className="relative truncate">{n.label}</span>
                  {n.badge > 0 && (
                    <span className={cn('relative ml-auto text-xs tabular', n.to === '/disputes' ? 'text-amber-700' : 'text-muted-foreground')} aria-label={`${n.badge} waiting`}>
                      {n.badge}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </LayoutGroup>

      <div className="space-y-1 border-t border-sidebar-border p-3 dark:border-white/[0.08]">
        <Link to="/" className="flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
          <ArrowUpLeft className="size-4 text-zinc-500" strokeWidth={STROKE} aria-hidden /> Home page
        </Link>
        <div className="flex items-center gap-1 rounded-md transition-colors hover:bg-sidebar-accent">
          <Link to="/settings" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-2 py-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50" title="Settings">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-[11px] font-semibold text-foreground ring-1 ring-border dark:bg-white/[0.06] dark:ring-white/[0.08]">{initials(name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm leading-5 font-medium">{name}</span>
              <span className="block truncate text-xs leading-4 text-muted-foreground">{roleLabel(user.role)}</span>
            </span>
          </Link>
          <Button variant="ghost" size="icon-sm" className="mr-1 rounded-md text-muted-foreground hover:text-foreground" onClick={signOut} disabled={signingOut} aria-label="Sign out" title="Sign out">
            {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut strokeWidth={STROKE} aria-hidden />}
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
  const location = useLocation()
  const { theme, toggle } = useTheme()

  const run = (fn: () => void) => {
    onOpenChange(false)
    // Let the dialog close before opening another one.
    window.setTimeout(fn, 60)
  }

  const contracts = data?.contracts ?? []

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Search and jump" description="Jump to a module, a contract or a milestone" className="sm:max-w-xl">
      {/* This shadcn CommandDialog no longer adds the cmdk root, and cmdk parts crash without it. */}
      <Command filter={paletteFilter}>
        <CommandInput placeholder="Jump to a module, contract or milestone…" />
        <CommandList className="max-h-96">
          <CommandEmpty>Nothing matches. Try a contract or milestone name.</CommandEmpty>
          <CommandGroup heading="Modules">
            {modulesFor(user.role).map((m) => (
              <CommandItem key={m.to} value={paletteValue(m.label, 'page')} keywords={[m.keywords]} onSelect={() => run(() => navigate(m.to))}>
                <m.icon aria-hidden /> {m.label}
                {location.pathname.startsWith(m.to) && <CommandShortcut>Current</CommandShortcut>}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Actions">
            {user.role === 'CLIENT' && (
              <CommandItem value={paletteValue('New contract', 'do')} keywords={['create add']} onSelect={() => run(() => actions.open({ kind: 'create-contract' }))}>
                <Plus aria-hidden /> New contract
              </CommandItem>
            )}
            {(user.role === 'CLIENT' || user.role === 'FREELANCER') && contracts[0] && (
              <CommandItem value={paletteValue('Share WhatsApp invite', 'do')} keywords={['message link']} onSelect={() => run(() => actions.open({ kind: 'share', contract: contracts[0] }))}>
                <MessageCircle aria-hidden /> Share WhatsApp invite
              </CommandItem>
            )}
            {user.role !== 'ARBITRATOR' && (
              <CommandItem value={paletteValue('Receipts & CSV export', 'do')} keywords={['download archive']} onSelect={() => run(() => navigate('/payments'))}>
                <Receipt aria-hidden /> Receipts &amp; CSV export
              </CommandItem>
            )}
            <CommandItem value={paletteValue('Refresh data', 'do')} keywords={['reload']} onSelect={() => run(() => void refresh())}>
              <RefreshCw aria-hidden /> Refresh data
            </CommandItem>
            <CommandItem value={paletteValue('Switch theme', 'do')} keywords={['appearance dark light mode toggle obsidian alabaster']} onSelect={() => run(toggle)}>
              {theme === 'dark' ? <Sun aria-hidden /> : <Moon aria-hidden />} Switch to {theme === 'dark' ? 'Alabaster Light' : 'Obsidian Dark'}
            </CommandItem>
            <CommandItem value={paletteValue('Home page', 'do')} keywords={['marketing site']} onSelect={() => run(() => navigate('/'))}>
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
                    value={paletteValue(c.title, `c${c.id}`)}
                    keywords={[c.clientName, c.freelancerName]}
                    onSelect={() => run(() => navigate('/contracts', { state: { contractId: c.id, at: Date.now() } }))}
                  >
                    <FileText aria-hidden />
                    <span className="truncate">{c.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {user.role === 'CLIENT' ? c.freelancerName : user.role === 'FREELANCER' ? c.clientName : `${c.clientName} → ${c.freelancerName}`}
                    </span>
                    <CommandShortcut>
                      <StatusPill status={c.status} className="h-5 text-xs" />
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
                      value={paletteValue(m.title, `m${m.id}`)}
                      keywords={[c.title]}
                      onSelect={() => run(() => navigate(m.status === 'DISPUTED' ? '/disputes' : '/contracts', { state: { contractId: c.id, milestoneId: m.id, at: Date.now() } }))}
                    >
                      <span className="grid size-4 place-items-center rounded bg-muted text-xs font-semibold">{m.seq}</span>
                      <span className="truncate">{m.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{c.title}</span>
                      <CommandShortcut>
                        <StatusPill status={m.status} className="h-5 text-xs" />
                      </CommandShortcut>
                    </CommandItem>
                  )),
                )}
              </CommandGroup>
            </>
          )}

        </CommandList>
      </Command>
    </CommandDialog>
  )
}
