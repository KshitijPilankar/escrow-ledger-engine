/*
 * Small shared Overview pieces: the hairline surface, row hover, typography-only section titles and
 * quiet links. Hover is a colour change only (150 ms, ease-out); no blur, no transition-all.
 */
import { useId } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { GLIDE } from '@/lib/motion'
import { STROKE } from '../shell-kit'

export { STROKE }

/**
 * Overview card: crisp white on alabaster with a faint slate hairline and a soft two-layer lift (a 1 px
 * contact shadow plus a wide, low ambient one); razor-flat #101015 with a white hairline on obsidian.
 */
export const SURFACE =
  'rounded-2xl border border-slate-900/[0.07] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-14px_rgba(15,23,42,0.10)] dark:border-white/[0.08] dark:bg-[#101015] dark:shadow-none'

/** Hairline between rows and under headings. */
export const RULE = 'border-slate-900/[0.06] dark:border-white/[0.07]'
export const DIVIDE = 'divide-slate-900/[0.06] dark:divide-white/[0.07]'

/** Row hover and keyboard focus: background only. */
export const ROW =
  'transition-colors duration-150 ease-out outline-none hover:bg-slate-900/[0.025] focus-visible:bg-slate-900/[0.04] dark:hover:bg-white/[0.025] dark:focus-visible:bg-white/[0.04]'

/**
 * A rupee figure in Newsreader. Neither serif ships "₹", so the sign is set in Inter at a matched
 * optical scale (0.86em, regular, softened) instead of falling back to a system font mid-figure.
 * `text` is an already formatted amount ("₹1,05,000"); no ".00" on whole rupees comes from the caller.
 */
export function Rupees({ text, className }: { text: string; className?: string }) {
  const at = text.indexOf('₹')
  if (at < 0) return <span className={cn('figure-serif', className)}>{text}</span>
  return (
    <span className={cn('figure-serif whitespace-nowrap', className)}>
      {text.slice(0, at)}
      <span className="mr-[0.06em] font-sans text-[0.86em] font-normal tracking-normal opacity-80">₹</span>
      {text.slice(at + 1)}
    </span>
  )
}

export function QuietLink({ to, children, className }: { to: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'group inline-flex shrink-0 items-center gap-1 rounded-md text-sm text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
        className,
      )}
    >
      {children}
      <ArrowRight className="size-3.5 transition-[translate] duration-150 ease-out group-hover:translate-x-0.5" strokeWidth={STROKE} aria-hidden />
    </Link>
  )
}

/** Heading row: title on the left, optional quiet content on the right. Never a count. */
export function SectionTitle({ id, title, children, className }: { id: string; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1.5', className)}>
      <h2 id={id} className="text-sm font-medium">
        {title}
      </h2>
      {children}
    </div>
  )
}

/** Hairline segmented control; the active pill glides between options. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  const pill = useId()
  return (
    <div className="inline-grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border border-slate-900/[0.07] bg-slate-900/[0.03] p-0.5 dark:border-white/[0.07] dark:bg-white/[0.04]" role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = value === o.id
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              'relative rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
              on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {on && <motion.span layoutId={pill} transition={GLIDE} className="absolute inset-0 rounded-md bg-white shadow-xs ring-1 ring-slate-900/[0.08] dark:bg-white/[0.1] dark:ring-white/[0.08]" />}
            <span className="relative">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}

export function ErrorBanner({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-6 flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
      <AlertCircle className="size-4 shrink-0" strokeWidth={STROKE} aria-hidden /> {error}
      <Button size="sm" variant="outline" className="ml-auto h-7 rounded-md" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
