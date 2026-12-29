import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from 'cn'

/** Nothing to show: an icon, one line that says why, and the one thing to do about it. */
export function EmptyState({ icon: Icon, title, line, action, className }: { icon: LucideIcon; title: string; line: string; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center px-5 py-14 text-center', className)}>
      <span className="grid size-11 place-items-center rounded-full border bg-muted/60">
        <Icon className="size-5 text-muted-foreground" strokeWidth={1.5} aria-hidden />
      </span>
      <h2 className="mt-4 text-base font-medium">{title}</h2>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-pretty text-muted-foreground">{line}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
