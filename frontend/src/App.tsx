import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { SessionChangedBanner } from '@/components/session-banner'
import Landing from '@/pages/landing/Landing'
import AuthPage from '@/pages/auth/AuthPage'

// The signed-in app (charts, command palette, dialogs) loads only after sign-in.
const AppShell = lazy(() => import('@/pages/app/AppShell'))
const Dashboard = lazy(() => import('@/pages/app/Dashboard'))
const Inspector = lazy(() => import('@/pages/app/Inspector'))

function PageLoader() {
  return (
    <div className="grid min-h-[60svh] place-items-center">
      <Loader2 className="size-6 animate-spin text-primary" aria-label="Loading" />
    </div>
  )
}

export default function App() {
  return (
    <>
      <SessionChangedBanner />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/inspector" element={<Inspector />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
