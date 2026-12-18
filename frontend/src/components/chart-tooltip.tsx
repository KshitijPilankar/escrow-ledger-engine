import type { ReactNode } from 'react'
import { cn } from 'cn'

/**
 * Floating chart tooltip: always obsidian with a white hairline, in both workspace themes, so a
 * hover reading is crisp over light and dark plots alike.
 */
export function ChartTooltipCard({ title, children, className }: { title: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-44 rounded-xl border border-white/10 bg-[#16161d]/95 px-3 py-2.5 text-xs text-[#ededf3] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.55)] backdrop-blur-md', className)}>
      <p className="font-medium text-white">{title}</p>
      <div className="mt-2 space-y-1">{children}</div>
    </div>
  )
}

export function ChartTooltipRow({ label, value, swatch }: { label: ReactNode; value: ReactNode; swatch?: ReactNode }) {
  return (
    <p className="flex items-center justify-between gap-4">
      <span className="flex items-center gap-1.5 text-[#a8a8b8]">
        {swatch}
        {label}
      </span>
      <span className="font-medium tabular">{value}</span>
    </p>
  )
}
