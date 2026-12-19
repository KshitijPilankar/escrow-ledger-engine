import { useLayoutEffect, useSyncExternalStore } from 'react'

/**
 * Workspace theme. Obsidian Dark is the default so the step from the dark marketing site into
 * /dashboard is seamless; Alabaster Light is the alternative. The choice persists in localStorage
 * and syncs across tabs. `.dark` sits on <html> only while the workspace or the sign-in page is mounted (portals
 * such as dialogs and toasts inherit it); the marketing site keeps its own fixed palette. The inline
 * script in index.html sets the same state before React loads, so the first paint is already right.
 */
export type Theme = 'dark' | 'light'

const KEY = 'escrow.theme'
const listeners = new Set<() => void>()
let preference: Theme = readStored()
let workspaceMounts = 0

function readStored(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function applied(): Theme {
  return workspaceMounts > 0 && preference === 'dark' ? 'dark' : 'light'
}

function apply() {
  const root = document.documentElement
  root.classList.toggle('dark', applied() === 'dark')
  if (workspaceMounts > 0) root.dataset.surface = 'workspace'
  else delete root.dataset.surface
  root.style.colorScheme = workspaceMounts > 0 ? preference : ''
}

function emit() {
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    preference = readStored()
    apply()
    emit()
  })
}

export function setTheme(next: Theme) {
  preference = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    /* private mode: the choice lasts for this tab only */
  }
  apply()
  emit()
}

/** The saved preference and setters. */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => preference)
  return { theme, setTheme, toggle: () => setTheme(preference === 'dark' ? 'light' : 'dark') }
}

/** What is on screen right now: dark only inside the workspace with the dark preference. */
export function useAppliedTheme(): Theme {
  return useSyncExternalStore(subscribe, applied)
}

/** Call once at the top of a themed page (workspace shell, sign-in): applies the preference before first paint. */
export function useWorkspaceTheme() {
  useLayoutEffect(() => {
    workspaceMounts++
    apply()
    emit()
    return () => {
      workspaceMounts--
      apply()
      emit()
    }
  }, [])
}
