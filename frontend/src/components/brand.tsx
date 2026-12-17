import { Link } from 'react-router-dom'
import { cn } from 'cn'

/** Shield-and-lock mark: a milestone path running into a locked vault. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'grid size-8 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-primary to-[oklch(0.42_0.2_268)] text-primary-foreground shadow-sm shadow-primary/30',
        className,
      )}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6L12 3Z" />
        <path d="m8.8 12.2 2.2 2.2 4.2-4.4" />
      </svg>
    </span>
  )
}

export function Brand({ to = '/', className, inverted = false }: { to?: string; className?: string; inverted?: boolean }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50', className)}>
      <BrandMark />
      <span className={cn('font-heading text-[15px] font-bold tracking-tight', inverted ? 'text-white' : 'text-foreground')}>
        Milestone<span className={inverted ? 'text-sky-300' : 'text-primary'}>Escrow</span>
      </span>
    </Link>
  )
}
