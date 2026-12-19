import { Link } from 'react-router-dom'
import { cn } from 'cn'

/** Shield-and-tick mark drawn in currentColor, so it reads on obsidian and alabaster alike. */
export function BrandMark({ className, filled = false }: { className?: string; filled?: boolean }) {
  return (
    <span
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-full',
        filled ? 'bg-primary text-primary-foreground' : 'ring-1 ring-current/25',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-[58%]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6L12 3Z" />
        <path d="m8.8 12.2 2.2 2.2 4.2-4.4" />
      </svg>
    </span>
  )
}

/** Wordmark: spaced small caps in medium weight. `inverted` is for obsidian grounds. */
export function Brand({ to = '/', className, inverted = false }: { to?: string; className?: string; inverted?: boolean }) {
  return (
    <Link
      to={to}
      aria-label="Milestone Escrow home"
      className={cn(
        'inline-flex items-center gap-2.5 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
        inverted ? 'text-mist' : 'text-foreground',
        className,
      )}
    >
      <BrandMark />
      <span className="text-[11.5px] font-medium tracking-[0.12em] whitespace-nowrap uppercase sm:text-[12.5px] sm:tracking-[0.16em]">
        Milestone <span className="opacity-70">Escrow</span>
      </span>
    </Link>
  )
}
