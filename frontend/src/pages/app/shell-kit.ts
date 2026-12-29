import { cn } from 'cn'
import type { AttentionItem } from './attention'

/**
 * The workspace's one solid button: crisp rounded-lg indigo, the same family as the marketing pages' primary.
 * Light mode sits one step deeper (indigo-600) because white on indigo-500 is 4.47:1, just under AA for 14 px text.
 * Use with <Button className={CTA}>; tailwind-merge drops the default variant's colours.
 */
export const CTA = cn(
  'h-9 gap-1.5 rounded-lg px-3.5 text-sm font-medium text-white',
  'motion-safe:hover:-translate-y-0.5',
  'bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600',
  '[&_svg]:stroke-[1.75]',
)

/** Icon stroke used across the shell and Overview. */
export const STROKE = 1.5

/** Flat 6 px status dots for attention rows (bell and Overview). No tinted pills. */
export const TONE_DOT: Record<AttentionItem['tone'], string> = {
  primary: 'bg-indigo-500',
  warning: 'bg-amber-500',
  success: 'bg-emerald-500',
  neutral: 'bg-zinc-400 dark:bg-zinc-500',
}

/** Hairline surface for Overview cards: white card on alabaster, #101015 on obsidian (the marketing pages' card). */
export const SURFACE = 'rounded-xl border bg-card dark:border-white/[0.08] dark:bg-[#101015]'
