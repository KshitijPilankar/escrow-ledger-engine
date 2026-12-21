import type { MouseEvent } from 'react'

/**
 * Marketing-site settings.
 *
 * LAUNCH_VIDEO_SRC: to show a real launch film instead of the built-in animated product reel, drop
 * the file at `frontend/public/launch-video.mp4` (served at /app/launch-video.mp4) and set this to
 * `${import.meta.env.BASE_URL}launch-video.mp4`. Leave it null to keep the reel. Both work offline.
 */
export const LAUNCH_VIDEO_SRC: string | null = null

/** Optional poster frame for the film, same folder. */
export const LAUNCH_VIDEO_POSTER: string | null = null

export const SITE_NAV = [
  { to: '/how-it-works', label: 'How it works' },
  { to: '/calculator', label: 'Calculator' },
  { to: '/security', label: 'Security' },
] as const

/** Mercury-measured motion: long, soft ease-out with no overshoot. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** Pages that sit on one #0B0B0F ground from header to footer. The header never changes theme there. */
export const DEEP_PAGES: ReadonlySet<string> = new Set(['/how-it-works', '/calculator', '/security'])

/** For links to a section of the same page: they scroll there and leave the address alone. */
export const scrollOnClick = (id: string) => (e: MouseEvent) => {
  e.preventDefault()
  scrollToSection(id)
}

export function scrollToSection(id: string) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
}
