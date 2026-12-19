import type { ReactNode } from 'react'
import { cn } from 'cn'

const STARS = [
  [12, 18, 0.24],
  [78, 12, 0.21],
  [38, 32, 0.08],
  [88, 38, 0.05],
  [58, 8, 0.21],
  [24, 44, 0.03],
]

/** A soft glow hugging the planet: the same falloff as a box-shadow of this offset, blur and spread. */
function glow(cy: string, r: string, up: number, blur: number, spread: number, rgb: string, alpha: number) {
  const stops = [
    [-1, 1],
    [-0.5, 0.84],
    [0, 0.5],
    [0.5, 0.16],
    [1, 0],
  ].map(([at, share]) => `rgba(${rgb},${(alpha * share).toFixed(3)}) calc(${r} + ${spread + at * blur}px)`)
  return `radial-gradient(circle at 50% calc(${cy} - ${up}px), ${stops.join(', ')})`
}

/** Front to back: planet, lit rim, two glows, stars, sky light, and rays that fade out with distance. */
function horizon(compact: boolean): string {
  const r = compact ? '130vw' : '110vw'
  const cy = `${compact ? 78 : 72}% + ${r}`
  const raysAt = compact ? '50% 100%' : '50% calc(100% - 6vmax)'
  return [
    `radial-gradient(circle at 50% calc(${cy}), #171721 calc(${r} - 0.5px), transparent calc(${r} + 0.5px))`,
    `radial-gradient(circle at 50% calc(${cy} - 1px), rgba(222,226,255,0.55) calc(${r} - 0.5px), transparent calc(${r} + 0.5px))`,
    glow(cy, r, 24, 80, 4, '110,124,255', 0.35),
    glow(cy, r, 80, 200, 40, '82,102,235', 0.18),
    ...STARS.map(([x, y, o]) => `radial-gradient(1px 1px at ${x}% ${y}%, rgba(237,237,243,${o}), transparent)`),
    'radial-gradient(70% 55% at 50% 100%, rgba(82,102,235,0.38), transparent 70%)',
    'radial-gradient(35% 30% at 74% 92%, rgba(255,178,128,0.14), transparent 70%)',
    'radial-gradient(30% 25% at 24% 96%, rgba(140,120,255,0.16), transparent 70%)',
    `radial-gradient(circle at ${raysAt}, rgba(23,23,33,0) 13vmax, #171721 77vmax)`,
    `repeating-conic-gradient(from 0deg at ${raysAt}, rgba(196,203,255,0.06) 0deg 0.9deg, transparent 0.9deg 6.5deg)`,
  ].join(', ')
}

/**
 * Obsidian sky with a planet horizon and light rays, drawn as the background of one element the size of
 * the hero. No masks, blurs, blends or layers larger than the screen, so scrolling only moves a finished
 * picture. `compact` is the shorter variant for inner pages.
 */
export function HorizonBackdrop({ compact = false }: { compact?: boolean }) {
  return <div className="pointer-events-none absolute inset-0 bg-obsidian" style={{ backgroundImage: horizon(compact) }} aria-hidden />
}

/** Dark page hero for inner pages: eyebrow, medium-weight display headline and sub-copy. */
export function PageHero({ eyebrow, title, children, actions }: { eyebrow: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section data-nav-theme="dark" className="relative isolate overflow-hidden text-mist">
      <HorizonBackdrop compact />
      <div className="relative mx-auto max-w-[1320px] px-5 pt-40 pb-28 sm:px-8 sm:pt-48 sm:pb-36">
        <div>
          <p className="eyebrow text-mist-3">{eyebrow}</p>
        </div>
        <div>
          <h1 className="display mt-5 max-w-4xl text-[2.25rem] leading-[1.1] text-mist sm:leading-[1.04] sm:text-6xl lg:text-[4.25rem]">{title}</h1>
        </div>
        {children && (
          <div>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-mist-2 sm:text-xl">{children}</p>
          </div>
        )}
        {actions && (
          <div>
            <div className="mt-9 flex flex-wrap gap-3">{actions}</div>
          </div>
        )}
      </div>
    </section>
  )
}

/** Section heading in the editorial cadence: small muted eyebrow, medium display title, sub-copy. */
export function SectionHead({ eyebrow, title, children, dark = false, className }: { eyebrow?: string; title: ReactNode; children?: ReactNode; dark?: boolean; className?: string }) {
  return (
    <div className={cn('max-w-3xl', className)}>
      {eyebrow && <p className={cn('eyebrow', dark ? 'text-mist-3' : 'text-ink-2')}>{eyebrow}</p>}
      <h2 className={cn('display mt-4 text-[2rem] sm:text-[2.75rem]', dark ? 'text-mist' : 'text-ink')}>{title}</h2>
      {children && <p className={cn('mt-5 text-lg leading-relaxed', dark ? 'text-mist-2' : 'text-ink-2')}>{children}</p>}
    </div>
  )
}

export function DarkBand({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} data-nav-theme="dark" className={cn('relative overflow-x-clip scroll-mt-20 bg-obsidian text-mist', className)}>
      <div className="mx-auto max-w-[1320px] px-5 py-24 sm:px-8 sm:py-32">{children}</div>
    </section>
  )
}

export function LightBand({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} data-nav-theme="light" className={cn('relative overflow-x-clip scroll-mt-20 bg-alabaster text-ink', className)}>
      <div className="mx-auto max-w-[1320px] px-5 py-24 sm:px-8 sm:py-32">{children}</div>
    </section>
  )
}
