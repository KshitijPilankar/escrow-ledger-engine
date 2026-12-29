import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from 'cn'
import { Reveal } from '../parts'
import { scrollToSection } from '../site-config'

// Shared pieces of the How it works page: one column, one section rhythm, one set of buttons and beams.

export const COLUMN = 'mx-auto max-w-6xl px-5 sm:px-8 xl:px-0'
export const FOCUS = 'outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

export function Section({ id, first = false, children }: { id?: string; first?: boolean; children: ReactNode }) {
  return (
    <section id={id} data-nav-theme="dark" className={cn('relative scroll-mt-12 overflow-x-clip', !first && 'border-t border-white/[0.07]')}>
      <div className={cn(COLUMN, 'py-20 sm:py-28', first && 'pt-16 sm:pt-20')}>{children}</div>
    </section>
  )
}

export function Heading({ title, children, className }: { title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <Reveal className={cn('max-w-2xl', className)}>
      <h2 className="text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-white sm:text-4xl">{title}</h2>
      {children && <p className="mt-4 text-base leading-relaxed text-pretty text-zinc-400">{children}</p>}
    </Reveal>
  )
}

export const BUTTON = cn('group inline-flex h-11 items-center justify-center gap-2 rounded-lg px-5 text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,translate,scale] duration-150 ease-out motion-safe:hover:-translate-y-0.5 active:scale-[0.97] motion-reduce:active:scale-100', FOCUS)

export function Arrow() {
  return <ArrowRight className="size-4 transition-[translate] duration-200 group-hover:translate-x-0.5" aria-hidden />
}

export function toSimulator(e: MouseEvent) {
  e.preventDefault()
  scrollToSection('simulator')
}

/* ------------------------------------------------------------ beams */

export type BeamTone = 'indigo' | 'emerald' | 'amber' | 'rose'
export const BEAM: Record<BeamTone, string> = { indigo: '#818CF8', emerald: '#34D399', amber: '#FBBF24', rose: '#FB7185' }

/** Three strokes that share one head: a short bright one and two longer faint ones, so the light has a tail without a blur. */
const TAIL = [
  [1, 0.16],
  [0.55, 0.34],
  [0.22, 0.95],
] as const

/** Dash props for one stroke of a light `size` long. It travels `run` units, then starts again (see `beam-run` in index.css). */
function dash(size: number, run: number, gap: number, seconds: number, delay: number, share: number) {
  const len = size * share
  return {
    strokeDasharray: `${len} ${gap - len}`,
    className: 'animate-[beam-run_var(--beam-s)_linear_infinite] motion-reduce:hidden',
    style: { '--beam-from': `${len}px`, '--beam-to': `${len - run}px`, '--beam-s': `${seconds}s`, animationDelay: `${delay}s`, animationFillMode: 'backwards' } as CSSProperties,
  }
}

/** The light that runs along a connector. `length` is the path's length in px. */
export function BeamPulse({ d, length, color, seconds = 2.4, delay = 0 }: { d: string; length: number; color: string; seconds?: number; delay?: number }) {
  const size = Math.min(72, length * 0.7)
  const run = length + size
  return TAIL.map(([share, opacity]) => (
    <path key={share} d={d} fill="none" stroke={color} strokeOpacity={opacity} strokeWidth={1.5} {...dash(size, run, run + size, seconds, delay, share)} />
  ))
}

/** A 1px light that circles the border of its `relative` parent, which must have a 1px border and `rounded-xl`. */
export function BorderBeam({ color }: { color: string }) {
  return (
    <svg aria-hidden className="pointer-events-none absolute -inset-px size-[calc(100%+2px)] overflow-visible motion-reduce:hidden">
      {TAIL.map(([share, opacity]) => {
        const { style, ...rest } = dash(22, 100, 100, 5, 0, share)
        return (
          <rect
            key={share}
            x={0.5}
            y={0.5}
            rx={16.3} // rounded-xl is 16.8px in this theme; the stroke runs half a pixel inside it
            pathLength={100}
            fill="none"
            stroke={color}
            strokeOpacity={opacity}
            strokeWidth={1}
            {...rest}
            style={{ ...style, width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }}
          />
        )
      })}
    </svg>
  )
}
