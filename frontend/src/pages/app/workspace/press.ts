/*
 * Contracts buttons: a crisp 150 ms press. It replaces the shared button's 1 px nudge; `scale` is listed
 * with the colours so the press eases too.
 */
export { CTA } from '../shell-kit'

export const PRESS =
  'transition-[color,background-color,border-color,opacity,scale] duration-150 ease-out active:not-aria-[haspopup]:translate-y-0 active:scale-[0.98] motion-reduce:transition-none'
