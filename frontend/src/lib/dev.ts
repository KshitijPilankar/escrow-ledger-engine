import { useEffect, useState } from 'react'

/** The roles /demo offers. The server signs them in by role: no password is ever in this bundle. */
export const DEMO_ACCOUNTS = [
  { role: 'CLIENT', name: 'Aarav Mehta' },
  { role: 'FREELANCER', name: 'Priya Nair' },
] as const

export type DemoRole = (typeof DEMO_ACCOUNTS)[number]['role']

interface DemoStatus {
  /** The password-free demo sign-in is on. */
  login: boolean
  /** The backend runs the dev profile, so the presenter endpoints exist. */
  devTools: boolean
}

const OFF: DemoStatus = { login: false, devTools: false }

let probe: Promise<DemoStatus> | null = null
/** The server's answer once it has arrived, so a later page doesn't wait for it again. */
let known: DemoStatus | null = null

function demoStatus(): Promise<DemoStatus> {
  probe ??= fetch('/api/auth/demo', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then(async (res) => {
      if (!res.ok) throw new Error(`Demo status failed with ${res.status}`)
      known = (await res.json()) as DemoStatus
      return known
    })
    .catch(() => {
      probe = null // Ask again next time
      return OFF
    })
  return probe
}

function useDemoStatus(): DemoStatus | null {
  const [status, setStatus] = useState(known)
  useEffect(() => {
    let alive = true
    void demoStatus().then((value) => {
      if (alive) setStatus(value)
    })
    return () => {
      alive = false
    }
  }, [])
  return status
}

/** Null until the server has answered, so a page never redirects on a guess. */
export function useDemoAvailable(): boolean | null {
  return useDemoStatus()?.login ?? null
}

/** True when the dev-only presenter tools can be offered. */
export function useDevMode(): boolean {
  return useDemoStatus()?.devTools ?? false
}
