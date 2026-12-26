import type { MouseEvent } from 'react'

/** The launch film and its poster, from `frontend/public/media/`. */
export const FILM_SRC = `${import.meta.env.BASE_URL}media/milestone-escrow-launch.mp4`
export const FILM_POSTER = `${import.meta.env.BASE_URL}media/launch-poster.jpg`
export const FILM_SECONDS = 33.73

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
