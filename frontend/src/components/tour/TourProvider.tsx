/*
 * Owns the guided tour for the signed-in workspace: opens it on the first visit to Overview, remembers
 * Skip and Finish, and lets Settings and the top bar replay it. Mounted inside AppShell only, so it never
 * reaches the marketing pages or /demo.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import type { SessionUser } from '@/lib/api'
import { greetingName } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useMedia } from '@/lib/use-media'
import { useWorkspace } from '@/lib/workspace'
import { SpotlightTour } from './SpotlightTour'
import { hasTour, stepsFor } from './steps'
import { markTourSeen, tourSeen, tourSwitchedOff } from './storage'

interface TourApi {
  /** False for roles with no tour. */
  available: boolean
  start: () => void
}

const TourContextValue = createContext<TourApi>({ available: false, start: () => {} })

export const useTour = () => useContext(TourContextValue)

export function TourProvider({ user, children }: { user: SessionUser; children: ReactNode }) {
  const [index, setIndex] = useState<number | null>(null)
  const { data } = useWorkspace()
  const { change } = useSession()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const compact = useMedia('(max-width: 639px)')
  const available = hasTour(user.role)
  const open = index !== null

  const firstName = greetingName(user.fullName, user.role)
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
  const steps = useMemo(() => stepsFor(user.role, { firstName, compact, isMac }), [user.role, firstName, compact, isMac])

  const start = useCallback(() => setIndex(0), [])

  // First visit: only from Overview, so a link to a contract or a dispute is never pulled away.
  const ready = !!data
  useEffect(() => {
    if (!ready || !available || pathname !== '/dashboard' || tourSwitchedOff() || tourSeen(user.id, user.role)) return
    const timer = window.setTimeout(start, 400)
    return () => window.clearTimeout(timer)
  }, [ready, available, pathname, user.id, user.role, start])

  // Another tab changed the session: get out of the way of its banner, without marking anything.
  useEffect(() => {
    if (change) setIndex(null)
  }, [change])

  const close = useCallback(
    (how: 'finished' | 'skipped') => {
      markTourSeen(user.id, user.role, how)
      setIndex(null)
    },
    [user.id, user.role],
  )

  const last = index === steps.length - 1
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return
      // The last step invites the shortcut: end the tour and let the palette open. Earlier, it would stack.
      if (last) close('finished')
      else {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, last, close])

  const value = useMemo(() => ({ available, start }), [available, start])

  return (
    <TourContextValue.Provider value={value}>
      {children}
      <AnimatePresence>
        {index !== null && (
          <SpotlightTour
            key="tour"
            steps={steps}
            index={index}
            compact={compact}
            onIndex={setIndex}
            onSkip={() => close('skipped')}
            onFinish={() => {
              close('finished')
              navigate('/dashboard', { replace: true })
            }}
          />
        )}
      </AnimatePresence>
    </TourContextValue.Provider>
  )
}
