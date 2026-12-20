import { use } from 'react'
import { cn } from 'cn'
import { LiveDrag } from './live'
import { PHASES } from './plan'

/** One hue from deep to pale, in the order the milestones are funded. `ink` is the figure on top of it. */
export const SEGMENTS = [
  { fill: '#4F46E5', ink: '#FFFFFF' },
  { fill: '#6366F1', ink: '#FFFFFF' },
  { fill: '#818CF8', ink: '#0B0B0F' },
  { fill: '#A5B4FC', ink: '#0B0B0F' },
  { fill: '#C7D2FE', ink: '#0B0B0F' },
] as const

interface AllocationBarProps {
  amounts: readonly number[]
  total: number
  active?: number | null
  onActive?: (index: number | null) => void
  className?: string
}

/**
 * The project as one bar. Every segment is as wide as the bar and slides to where its share starts, under the next
 * one, so a change of split moves transforms only. Segments that are not in use wait past the right edge.
 */
export function AllocationBar({ amounts, total, active = null, onActive, className }: AllocationBarProps) {
  const { live } = use(LiveDrag)
  return (
    <div aria-hidden data-bar onPointerLeave={onActive && (() => onActive(null))} className={cn('relative isolate overflow-hidden', className)}>
      {PHASES.map((name, i) => {
        const start = i < amounts.length ? (amounts.slice(0, i).reduce((a, b) => a + b, 0) / total) * 100 : 101
        return (
          <div
            key={name}
            data-segment={i}
            onPointerEnter={onActive && (() => onActive(i))}
            style={{ transform: `translateX(${start}%)` }}
            // Opaque, so a dimmed segment never shows the one underneath.
            className={cn('absolute inset-0 bg-[#101015]', !live && 'transition-transform duration-500 ease-out')}
          >
            <div
              style={{ backgroundColor: SEGMENTS[i].fill, color: SEGMENTS[i].ink }}
              className={cn(
                'absolute inset-y-0 right-0 flex items-center pl-2 text-xs font-medium tabular-nums transition-opacity duration-150',
                i === 0 ? 'left-0' : 'left-0.5',
                active !== null && active !== i && 'opacity-35',
              )}
            >
              {onActive && i + 1}
            </div>
          </div>
        )
      })}
    </div>
  )
}
