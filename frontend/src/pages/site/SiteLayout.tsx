import { Suspense, useEffect, useLayoutEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Menu, X } from 'lucide-react'
import { cn } from 'cn'
import { Brand } from '@/components/brand'
import { SitePageSkeleton } from '@/components/page-skeleton'
import { wasSignedIn } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { DEEP_PAGES, SITE_NAV, scrollToSection } from './site-config'

type NavTheme = 'dark' | 'light'

const HEADER_H = 72

/**
 * Which ground is under the header right now. Sections declare `data-nav-theme`; the header samples
 * the one that covers its own middle line, so it turns from mist-on-obsidian to ink-on-alabaster as
 * the page scrolls from a dark band into a light one.
 */
function useNavTheme(): { theme: NavTheme; scrolled: boolean } {
  const location = useLocation()
  const [state, setState] = useState<{ theme: NavTheme; scrolled: boolean }>({ theme: 'dark', scrolled: false })

  const deep = DEEP_PAGES.has(location.pathname)

  useLayoutEffect(() => {
    let frame = 0
    const sample = () => {
      frame = 0
      const y = HEADER_H / 2
      let theme: NavTheme = 'dark'
      if (!deep) for (const el of document.querySelectorAll<HTMLElement>('[data-nav-theme]')) {
        const r = el.getBoundingClientRect()
        if (r.top <= y && r.bottom > y) theme = (el.dataset.navTheme as NavTheme) ?? 'dark'
      }
      const scrolled = window.scrollY > 8
      setState((s) => (s.theme === theme && s.scrolled === scrolled ? s : { theme, scrolled }))
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sample)
    }
    sample()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [location.pathname, deep])

  return state
}

function SiteHeader() {
  const { user, status } = useSession()
  // Returning users get their header straight away instead of seeing "Sign in" swap out once the server answers.
  const signedIn = user !== null || (status === 'loading' && wasSignedIn())
  const { theme, scrolled } = useNavTheme()
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const dark = theme === 'dark'

  useEffect(() => setOpen(false), [location.pathname])

  return (
    <header
      className={cn(
        'sticky top-0 z-40 transition-[background-color,box-shadow] duration-200',
        dark ? 'text-mist' : 'text-ink',
        scrolled && (dark ? 'bg-[#0B0B0F] shadow-[0_1px_0_rgba(237,237,243,0.06)]' : 'bg-alabaster/95 shadow-[0_1px_0_rgba(42,41,36,0.08)]'),
      )}
      style={{ height: HEADER_H }}
    >
      <div className="mx-auto flex h-full max-w-[1320px] items-center gap-3 px-5 sm:gap-6 sm:px-8">
        <Brand inverted={dark} />
        <nav className="hidden items-center gap-1 lg:ml-10 lg:flex" aria-label="Site">
          {SITE_NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                cn(
                  'relative rounded-full px-4 py-2 text-[14px] transition-[background-color,opacity] outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  dark ? 'hover:bg-white/8' : 'hover:bg-ink/5',
                  isActive ? cn('font-medium', dark && 'text-white') : 'font-[420] opacity-80 hover:opacity-100',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {n.label}
                  {isActive && <motion.span layoutId="site-nav-dot" className="absolute bottom-0.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {signedIn ? (
            <PillLink to="/dashboard" tone="primary">
              <span className="hidden sm:inline">Open workspace</span>
              <span className="sm:hidden">Workspace</span>
              <ArrowRight className="hidden size-4 sm:block" aria-hidden />
            </PillLink>
          ) : (
            <>
              <Link
                to="/login"
                className={cn(
                  'hidden h-8 items-center rounded-full px-4 text-[14px] font-[420] transition-[background-color] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:inline-flex',
                  dark ? 'hover:bg-white/8' : 'hover:bg-ink/5',
                )}
              >
                Sign in
              </Link>
              <PillLink to="/register" tone="ghost">
                Get started
              </PillLink>
            </>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn('grid size-11 place-items-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50 lg:hidden', dark ? 'hover:bg-white/10' : 'hover:bg-ink/5')}
            aria-label="Open menu"
          >
            <Menu className="size-5" aria-hidden />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 bg-obsidian text-mist lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
          >
            <div className="flex items-center justify-between px-5" style={{ height: HEADER_H }}>
              <Brand inverted />
              <button type="button" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/60" aria-label="Close menu">
                <X className="size-5" aria-hidden />
              </button>
            </div>
            <nav className="flex flex-col px-5 pt-4" aria-label="Site">
              {[{ to: '/', label: 'Home' }, ...SITE_NAV, ...(signedIn ? [{ to: '/dashboard', label: 'Open workspace' }] : [{ to: '/login', label: 'Sign in' }, { to: '/register', label: 'Get started' }])].map((n, i) => (
                <motion.div key={n.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }}>
                  <Link to={n.to} className="block border-b border-white/10 py-4 text-2xl font-medium tracking-[-0.02em]">
                    {n.label}
                  </Link>
                </motion.div>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}

/** Mercury-style pill: 32-40 px tall, fully rounded, weight 420. */
export function PillLink({
  to,
  href,
  tone = 'primary',
  size = 'sm',
  className,
  children,
  onClick,
}: {
  to?: string
  href?: string
  tone?: 'primary' | 'glass' | 'ink' | 'outline' | 'ghost' | 'light'
  size?: 'sm' | 'lg'
  className?: string
  children: React.ReactNode
  onClick?: () => void
}) {
  const cls = cn(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-[440] whitespace-nowrap transition-[background-color,border-color,translate,scale,box-shadow] duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:active:scale-100',
    size === 'sm' ? 'h-8 px-4 text-[14px]' : 'h-11 px-6 text-[15px] sm:h-12 sm:text-base',
    tone === 'primary' && 'motion-safe:hover:-translate-y-0.5 bg-primary text-white shadow-[0_8px_24px_-12px_rgba(82,102,235,0.8)] hover:bg-[#4458e0]',
    tone === 'glass' && 'border border-[rgba(175,178,206,0.36)] bg-[rgba(175,178,206,0.2)] text-mist backdrop-blur hover:bg-[rgba(175,178,206,0.3)]',
    tone === 'ink' && 'bg-ink text-alabaster hover:bg-black',
    tone === 'outline' && 'border border-ink/15 bg-white/60 text-ink hover:border-ink/30 hover:bg-white',
    // Ghost takes its colour from the ground it sits on, so it reads on both dark and light headers.
    tone === 'ghost' && 'border border-current/25 hover:border-current/40 hover:bg-current/10',
    tone === 'light' && 'bg-white text-[#12141D] hover:bg-[#e4e4ec]',
    className,
  )
  if (to)
    return (
      <Link to={to} className={cls} onClick={onClick}>
        {children}
      </Link>
    )
  if (href)
    return (
      <a href={href} className={cls} onClick={onClick}>
        {children}
      </a>
    )
  return (
    <button type="button" className={cls} onClick={onClick}>
      {children}
    </button>
  )
}

const FOOTER_COLS: { title: string; links: { label: string; to: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Overview', to: '/' },
      { label: 'Milestone planner', to: '/calculator' },
      { label: 'Workspace', to: '/dashboard' },
      { label: 'Payments & receipts', to: '/payments' },
    ],
  },
  {
    title: 'How escrow works',
    links: [
      { label: 'Lock, deliver, release', to: '/how-it-works' },
      { label: 'Live simulator', to: '/how-it-works#simulator' },
      { label: 'Roles explained', to: '/how-it-works#roles' },
      { label: 'Questions', to: '/how-it-works#faq' },
    ],
  },
  {
    title: 'Trust & safety',
    links: [
      { label: 'Security', to: '/security' },
      { label: 'Duplicate-payment protection', to: '/security#duplicates' },
      { label: 'Balanced books', to: '/security#ledger' },
      { label: 'Ledger Inspector', to: '/inspector' },
    ],
  },
  {
    title: 'Account',
    links: [
      { label: 'Sign in', to: '/login' },
      { label: 'Create an account', to: '/register' },
      { label: 'Contracts', to: '/contracts' },
      { label: 'Disputes', to: '/disputes' },
    ],
  },
]

function SiteFooter({ deep }: { deep: boolean }) {
  return (
    <footer data-nav-theme="dark" className={cn('relative overflow-hidden text-mist', deep ? 'border-t border-white/[0.07] bg-[#0B0B0F]' : 'bg-obsidian')}>
      <div className="mx-auto max-w-[1320px] px-5 pt-20 pb-10 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr_1fr_1.25fr_0.85fr] lg:gap-8 xl:gap-10">
          <div>
            <Brand inverted />
            <p className="mt-5 max-w-xs text-[15px] leading-relaxed text-mist-2">
              Milestone escrow for Indian freelancers and the people who hire them. Every rupee sits in exactly one account at a time.
            </p>
          </div>
          {FOOTER_COLS.map((col) => (
            <div key={col.title}>
              <p className="text-[15px] text-mist-3">{col.title}</p>
              <ul className="mt-2 lg:mt-5 lg:space-y-3">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link to={l.to} className="flex min-h-11 items-center text-[15px] font-[420] whitespace-nowrap lg:min-h-0 text-mist transition-opacity hover:opacity-70">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 border-t border-white/10 pt-8 text-xs leading-relaxed text-mist-3">
          <p className="max-w-4xl">Payments are simulated. Amounts are shown in Indian rupees and no bank, card or UPI account is ever charged.</p>
          <p className="mt-6">© {new Date().getFullYear()} Milestone Escrow</p>
        </div>
      </div>
    </footer>
  )
}

/** Scroll to the top on page change, or to the #hash when there is one. */
function ScrollManager() {
  const { pathname, hash } = useLocation()
  // Before paint: the new page must never show for a frame at the old page's scroll position.
  useLayoutEffect(() => {
    if (hash) {
      const id = hash.slice(1)
      // On a first load the page is still on its way: wait for the section, for up to 8 s.
      let tries = 100
      const t = window.setInterval(() => {
        const found = document.getElementById(id) !== null
        if (found) scrollToSection(id)
        if (found || --tries === 0) window.clearInterval(t)
      }, 80)
      return () => window.clearInterval(t)
    }
    window.scrollTo({ top: 0 })
  }, [pathname, hash])
  return null
}

export default function SiteLayout() {
  const deep = DEEP_PAGES.has(useLocation().pathname)
  return (
    <div className={cn('min-h-svh', deep ? 'bg-[#0B0B0F]' : 'bg-obsidian')}>
      <ScrollManager />
      <SiteHeader />
      {/* The header floats over each page's dark hero. */}
      <main style={{ marginTop: -HEADER_H }}>
        {/* One boundary for every page: a navigation keeps the current page up until the next one is ready. */}
        <Suspense fallback={<SitePageSkeleton />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter deep={deep} />
    </div>
  )
}
