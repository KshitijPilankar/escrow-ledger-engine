import { useEffect, useState } from 'react'
import type { UserRole } from '@/lib/api'

/**
 * Seeded local test accounts from DevDataSeeder (dev profile only, `.test` TLD). They are only ever
 * rendered when the backend answers as the dev profile.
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

const REMEMBERED_KEY = 'escrow.demo-tools'

function remembered(): boolean {
  try {
    return localStorage.getItem(REMEMBERED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * The sign-in page asks the server (`probe: true`). Other pages only ask when sign-in already found
 * the dev profile, so outside it nobody's console fills with 404s.
 */
export function useDevMode({ probe: ask }: { probe: boolean }): boolean {
  const [dev, setDev] = useState(import.meta.env.DEV)
  useEffect(() => {
    if (!ask && !remembered()) return
    let alive = true
    void detectDevProfile().then((value) => {
      try {
        if (value) localStorage.setItem(REMEMBERED_KEY, '1')
        else localStorage.removeItem(REMEMBERED_KEY)
      } catch {
        /* storage can be blocked */
      }
      if (alive) setDev(value)
    })
    return () => {
      alive = false
    }
  }, [ask])
  return dev
}
