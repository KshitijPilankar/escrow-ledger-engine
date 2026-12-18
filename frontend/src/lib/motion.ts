import type { Transition } from 'framer-motion'

/** Mercury-measured ease-out: long, soft, no overshoot. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const

/** Shared-element glide for active indicators (layoutId): critically damped, no bounce. */
export const GLIDE: Transition = { type: 'spring', stiffness: 520, damping: 44, mass: 0.9 }

/** Route change inside the workspace. */
export const PAGE: Transition = { duration: 0.16, ease: EASE_OUT }

/** Dialogs and drawers: a firm spring that settles without a visible bounce. */
export const SHEET: Transition = { type: 'spring', stiffness: 420, damping: 38, mass: 0.9 }
