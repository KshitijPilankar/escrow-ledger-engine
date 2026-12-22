import { lazy, useEffect, useState, type ComponentType } from 'react'
import { useLocation } from 'react-router-dom'

type PageModule = { default: ComponentType }

/**
 * A lazy page whose code can be fetched ahead of time. Once the code has arrived the page renders
 * straight away: React.lazy alone would still suspend for a tick and flash the skeleton.
 */
function page(load: () => Promise<PageModule>) {
  let loaded: ComponentType | null = null
  let pending: Promise<unknown> | null = null
  const fetchOnce = () =>
    load().then((m) => {
      loaded = m.default
      return m
    })
  const Lazy = lazy(fetchOnce)

  function Page() {
    // Fixed for the life of this mount, so a page never remounts when its preload finishes.
    const [Component] = useState<ComponentType>(() => loaded ?? Lazy)
    return <Component />
  }
  Page.preload = () => {
    if (loaded) return
    // A failed preload is silent and retried on the next hover; opening the page still reports it.
    pending ??= fetchOnce().catch(() => {
      pending = null
    })
  }
  return Page
}

export const HowItWorksPage = page(() => import('@/pages/site/HowItWorksPage'))
export const CalculatorPage = page(() => import('@/pages/site/CalculatorPage'))
export const SecurityPage = page(() => import('@/pages/site/SecurityPage'))
export const AppShell = page(() => import('@/pages/app/AppShell'))
export const Overview = page(() => import('@/pages/app/Dashboard'))
export const ContractsPage = page(() => import('@/pages/app/ContractsPage'))
export const PaymentsPage = page(() => import('@/pages/app/PaymentsPage'))
export const DisputesPage = page(() => import('@/pages/app/DisputesPage'))
export const Inspector = page(() => import('@/pages/app/Inspector'))
export const SettingsPage = page(() => import('@/pages/app/SettingsPage'))

type Preloadable = { preload: () => void }

const SITE_PAGES: Record<string, Preloadable> = {
  '/how-it-works': HowItWorksPage,
  '/calculator': CalculatorPage,
  '/security': SecurityPage,
}
const WORKSPACE_PAGES: Record<string, Preloadable> = {
  '/dashboard': Overview,
  '/contracts': ContractsPage,
  '/payments': PaymentsPage,
  '/disputes': DisputesPage,
  '/inspector': Inspector,
  '/settings': SettingsPage,
  // The role picker ships with AppShell; the dashboard is what opens right after it.
  '/onboarding': Overview,
}

/** The router ignores case and a trailing slash, so these lookups do too. One contract or case ("/contracts/42") is its list page. */
const normal = (path: string) => path.toLowerCase().replace(/\/+$/, '').replace(/^\/(contracts|disputes)\/[^/]+$/, '/$1') || '/'

/** Only sign-in and the workspace need to know who is signed in; marketing pages and dead links don't. */
export const needsSession = (path: string) => ['/login', '/register', '/demo', ...Object.keys(WORKSPACE_PAGES)].includes(normal(path))

function preloadPath(raw: string) {
  const path = normal(raw)
  SITE_PAGES[path]?.preload()
  if (path in WORKSPACE_PAGES) {
    AppShell.preload()
    WORKSPACE_PAGES[path].preload()
  }
}

/** Called once at boot: fetches the opened page's code alongside the session check instead of after it. */
export const preloadCurrentPage = () => preloadPath(window.location.pathname.slice(import.meta.env.BASE_URL.length - 1))

function whenIdle(fn: () => void): () => void {
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(fn, { timeout: 2500 })
    return () => window.cancelIdleCallback(id)
  }
  const id = setTimeout(fn, 600)
  return () => clearTimeout(id)
}

/**
 * Fetches page code before it is asked for: on hover or keyboard focus of any in-app link, and the
 * likely next pages once the browser is idle.
 */
export function usePagePreload() {
  const { pathname } = useLocation()

  useEffect(() => {
    const base = import.meta.env.BASE_URL.replace(/\/$/, '')
    const onIntent = (e: Event) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null
      if (!link || link.origin !== window.location.origin || !link.pathname.startsWith(`${base}/`)) return
      preloadPath(link.pathname.slice(base.length))
    }
    document.addEventListener('pointerover', onIntent, { passive: true })
    document.addEventListener('focusin', onIntent)
    return () => {
      document.removeEventListener('pointerover', onIntent)
      document.removeEventListener('focusin', onIntent)
    }
  }, [])

  const area = normal(pathname) in WORKSPACE_PAGES ? 'workspace' : needsSession(pathname) ? 'auth' : 'site'
  useEffect(() => {
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return
    return whenIdle(() => {
      if (area === 'site') Object.values(SITE_PAGES).forEach((p) => p.preload())
      else if (area === 'workspace') Object.values(WORKSPACE_PAGES).forEach((p) => p.preload())
      else preloadPath('/dashboard')
    })
  }, [area])
}
