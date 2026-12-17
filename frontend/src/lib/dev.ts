import { useEffect, useState } from 'react'
import type { UserRole } from '@/lib/api'

/**
 * Seeded local test accounts from DevDataSeeder (dev profile only, `.test` TLD). They are only ever
 * rendered when the backend answers as the dev profile, exactly like the JSP DevRoleSwitcher.
 */
export interface DevAccount {
  role: UserRole
  name: string
  email: string
  password: string
}

export const DEV_ACCOUNTS: readonly DevAccount[] = [
  { role: 'CLIENT', name: 'Aarav Mehta', email: 'client@escrow.test', password: 'Client@1234' },
  { role: 'FREELANCER', name: 'Priya Nair', email: 'freelancer@escrow.test', password: 'Freelancer@1234' },
  { role: 'ARBITRATOR', name: 'Rohan Kulkarni', email: 'arbitrator@escrow.test', password: 'Arbitrator@1234' },
  { role: 'ADMIN', name: 'Platform Admin', email: 'admin@escrow.test', password: 'Admin@1234' },
]

let probe: Promise<boolean> | null = null

/**
 * True when the backend runs the dev profile. The SPA is static, so it asks a dev-only route:
 * `/dev/ui-kit` exists only under `@Profile("dev")` and is a 404 otherwise. Vite's own dev server
 * counts as dev too (it only proxies /api).
 */
export function detectDevProfile(): Promise<boolean> {
  if (import.meta.env.DEV) return Promise.resolve(true)
  probe ??= fetch('/dev/ui-kit', { method: 'HEAD', credentials: 'same-origin' })
    .then((res) => res.ok)
    .catch(() => false)
  return probe
}

export function useDevMode(): boolean {
  const [dev, setDev] = useState(import.meta.env.DEV)
  useEffect(() => {
    let alive = true
    void detectDevProfile().then((value) => alive && setDev(value))
    return () => {
      alive = false
    }
  }, [])
  return dev
}
