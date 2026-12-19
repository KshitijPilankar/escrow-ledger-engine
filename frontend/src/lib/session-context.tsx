import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  getSessionUser,
  onSessionChange,
  refreshSession,
  session,
  type SessionChange,
  type SessionUser,
} from '@/lib/api'

type Status = 'loading' | 'ready' | 'offline'

interface SessionContextValue {
  status: Status
  user: SessionUser | null
  /** Set when another tab signed in as someone else or signed out. Writes are locked until reload. */
  change: SessionChange | null
  recheck: () => Promise<void>
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading')
  const [user, setUser] = useState<SessionUser | null>(getSessionUser())
  const [change, setChange] = useState<SessionChange | null>(null)

  const recheck = useCallback(async () => {
    try {
      const me = await refreshSession()
      setUser(me)
      setStatus('ready')
    } catch {
      setStatus('offline')
    }
  }, [])

  useEffect(() => {
    void recheck()
    const offUser = onSessionChange((next) => {
      setUser(next)
      setStatus('ready')
      // Signing in here (sign-in form, demo accounts) clears a stale cross-tab warning.
      if (next) setChange(null)
    })
    const offChange = session.onChange(setChange)
    return () => {
      offUser()
      offChange()
    }
  }, [recheck])

  const value = useMemo(() => ({ status, user, change, recheck }), [status, user, change, recheck])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}
