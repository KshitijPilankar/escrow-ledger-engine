/*
 * What the guided tour remembers. "Seen" is kept per account and role in localStorage, so Skip or Finish
 * stops it auto-opening for good. `?tour=off` switches auto-opening off for the whole tab (scripts and
 * tests); `?tour=on` switches it back. Replay always works.
 */
const OFF_KEY = 'escrow.tour.off'
const seenKey = (userId: number, role: string) => `escrow.tour.${userId}.${role}`

// Covers a browser that refuses storage: the tour still doesn't come back before a reload.
const memory = new Set<string>()
let off = false

/** Call once at start-up, before sign-in redirects drop the query string. */
export function captureTourFlag() {
  const flag = new URLSearchParams(window.location.search).get('tour')
  if (flag === 'off') off = true
  try {
    if (flag === 'off') sessionStorage.setItem(OFF_KEY, '1')
    else if (flag === 'on') sessionStorage.removeItem(OFF_KEY)
    off = sessionStorage.getItem(OFF_KEY) === '1'
  } catch {
    /* storage blocked: the in-memory flag stands */
  }
}

export const tourSwitchedOff = () => off

export function tourSeen(userId: number, role: string): boolean {
  const key = seenKey(userId, role)
  try {
    return memory.has(key) || localStorage.getItem(key) !== null
  } catch {
    return memory.has(key)
  }
}

export function markTourSeen(userId: number, role: string, how: 'finished' | 'skipped') {
  const key = seenKey(userId, role)
  memory.add(key)
  try {
    localStorage.setItem(key, how)
  } catch {
    /* storage blocked: remembered until reload */
  }
}
