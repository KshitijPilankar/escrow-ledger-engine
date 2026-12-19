import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import {
  getSessionUser,
  onSessionChange,
  refreshSession,
  session,
  wasSignedIn,
  type SessionChange,
  type SessionUser,
} from '@/lib/api'
import { needsSession } from '@/lib/pages'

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

  // A visitor who never signed in has no session to ask about, so the marketing pages skip the call
  // (it would only log a 401). The sign-in page and the workspace always ask; until then the status
  // stays 'loading', which the marketing pages don't look at.
  const { pathname } = useLocation()
  const needed = needsSession(pathname) || wasSignedIn()
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!needed || asked) return
    setAsked(true)
    void recheck()
  }, [needed, asked, recheck])

  useEffect(() => {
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
  }, [])

  const value = useMemo(() => ({ status, user, change, recheck }), [status, user, change, recheck])
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}
