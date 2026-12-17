import { useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatInr, formatWhen, refreshSession, roleLabel, type SessionUser } from '@/lib/api'

type Probe = { state: 'checking' } | { state: 'signed-in'; user: SessionUser } | { state: 'signed-out' } | { state: 'offline' }

/**
 * Step 1 placeholder: proves the /app mount, the router, the bundled fonts (₹) and the API
 * proxy/session wiring. Real screens replace this in Step 2.
 */
function Foundation() {
  const [probe, setProbe] = useState<Probe>({ state: 'checking' })
  const [openedAt] = useState(() => new Date())

  useEffect(() => {
    refreshSession()
      .then((user) => setProbe(user ? { state: 'signed-in', user } : { state: 'signed-out' }))
      .catch(() => setProbe({ state: 'offline' }))
  }, [])

  return (
    <main className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-6 p-6">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <ShieldCheck className="size-5" aria-hidden />
        </span>
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Milestone Escrow</h1>
          <p className="text-sm text-muted-foreground">React workspace (foundation build)</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-heading">Connection</CardTitle>
          <CardDescription>Session read from the Spring Boot API.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2 text-sm">
          {probe.state === 'checking' && <span className="text-muted-foreground">Checking session…</span>}
          {probe.state === 'signed-in' && (
            <>
              <Badge>{roleLabel(probe.user.role)}</Badge>
              <span>
                Signed in as <strong>{probe.user.fullName}</strong>
              </span>
            </>
          )}
          {probe.state === 'signed-out' && (
            <span>
              Not signed in. <a className="font-medium underline underline-offset-4" href="/login">Sign in</a>{' '}
              on the current site, then come back.
            </span>
          )}
          {probe.state === 'offline' && <span className="text-destructive">The API is not reachable.</span>}
        </CardContent>
      </Card>

      <p className="text-sm tabular-nums text-muted-foreground">
        {formatInr(12_345_678)} held in escrow · {formatWhen(openedAt)}
      </p>
    </main>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<Foundation />} />
    </Routes>
  )
}
