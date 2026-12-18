import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { SessionChangedBanner } from '@/components/session-banner'
import AuthPage from '@/pages/auth/AuthPage'
import Home from '@/pages/site/Home'
import SiteLayout from '@/pages/site/SiteLayout'

// Inner marketing pages and the signed-in app load on demand.
const HowItWorksPage = lazy(() => import('@/pages/site/HowItWorksPage'))
const CalculatorPage = lazy(() => import('@/pages/site/CalculatorPage'))
const SecurityPage = lazy(() => import('@/pages/site/SecurityPage'))
const AppShell = lazy(() => import('@/pages/app/AppShell'))
const Overview = lazy(() => import('@/pages/app/Dashboard'))
const ContractsPage = lazy(() => import('@/pages/app/ContractsPage'))
const PaymentsPage = lazy(() => import('@/pages/app/PaymentsPage'))
const DisputesPage = lazy(() => import('@/pages/app/DisputesPage'))
const Inspector = lazy(() => import('@/pages/app/Inspector'))
const SettingsPage = lazy(() => import('@/pages/app/SettingsPage'))

function PageLoader({ dark = false }: { dark?: boolean }) {
  return (
    <div className={dark ? 'grid min-h-svh place-items-center bg-obsidian' : 'grid min-h-[60svh] place-items-center'}>
      <Loader2 className={dark ? 'size-6 animate-spin text-mist-3' : 'size-6 animate-spin text-primary'} aria-label="Loading" />
    </div>
  )
}

export default function App() {
  return (
    <>
      <SessionChangedBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/how-it-works" element={<Suspense fallback={<PageLoader dark />}><HowItWorksPage /></Suspense>} />
            <Route path="/calculator" element={<Suspense fallback={<PageLoader dark />}><CalculatorPage /></Suspense>} />
            <Route path="/security" element={<Suspense fallback={<PageLoader dark />}><SecurityPage /></Suspense>} />
          </Route>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<Overview />} />
            <Route path="/contracts" element={<ContractsPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/disputes" element={<DisputesPage />} />
            <Route path="/inspector" element={<Inspector />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
