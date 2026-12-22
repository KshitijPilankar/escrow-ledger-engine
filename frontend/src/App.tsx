import { Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { WorkspaceSkeleton } from '@/components/page-skeleton'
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
import DemoAccessPage from '@/pages/auth/DemoAccessPage'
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
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/calculator" element={<CalculatorPage />} />
            <Route path="/security" element={<SecurityPage />} />
          </Route>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/demo" element={<DemoAccessPage />} />
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<Overview />} />
            <Route path="/contracts/:id?" element={<ContractsPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/disputes/:id?" element={<DisputesPage />} />
            <Route path="/inspector" element={<Inspector />} />
            <Route path="/settings" element={<SettingsPage />} />
            {/* AppShell shows the role picker here, or sends the user on if they already have a role. */}
            <Route path="/onboarding" element={null} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  )
}
