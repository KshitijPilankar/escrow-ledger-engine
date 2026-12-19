import { Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { SitePageSkeleton, WorkspaceSkeleton } from '@/components/page-skeleton'
import { SessionChangedBanner } from '@/components/session-banner'
import {
  AppShell,
  CalculatorPage,
  ContractsPage,
  DisputesPage,
  HowItWorksPage,
  Inspector,
  Overview,
  PaymentsPage,
  SecurityPage,
  SettingsPage,
  usePagePreload,
} from '@/lib/pages'
import AuthPage from '@/pages/auth/AuthPage'
import NotFoundPage from '@/pages/NotFoundPage'
import Home from '@/pages/site/Home'
import SiteLayout from '@/pages/site/SiteLayout'

export default function App() {
  const { pathname } = useLocation()
  usePagePreload()
  return (
    <>
      <SessionChangedBanner />
      <Suspense fallback={<WorkspaceSkeleton path={pathname} />}>
        <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/how-it-works" element={<Suspense fallback={<SitePageSkeleton />}><HowItWorksPage /></Suspense>} />
            <Route path="/calculator" element={<Suspense fallback={<SitePageSkeleton />}><CalculatorPage /></Suspense>} />
            <Route path="/security" element={<Suspense fallback={<SitePageSkeleton />}><SecurityPage /></Suspense>} />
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
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  )
}
