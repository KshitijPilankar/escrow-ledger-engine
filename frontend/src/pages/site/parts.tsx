import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { EASE_OUT } from './site-config'

/**
 * Obsidian sky with a rising planet horizon, slow light rays and film grain. Pure CSS and inline SVG:
 * nothing is fetched, so it renders offline. `compact` is the shorter variant for inner pages.
 */
export function HorizonBackdrop({ compact = false }: { compact?: boolean }) {
  const reduce = useReducedMotion()
  const loop = (duration: number) => (reduce ? { duration: 0 } : { duration, repeat: Infinity, repeatType: 'mirror' as const, ease: 'easeInOut' as const })

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-obsidian" aria-hidden>
      {/* Star dust, only in the upper sky. */}
      <div
        className="absolute inset-0 opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_55%)]"
        style={{
          backgroundImage:
            'radial-gradient(1px 1px at 12% 18%, rgba(237,237,243,.7), transparent), radial-gradient(1px 1px at 78% 12%, rgba(237,237,243,.55), transparent), radial-gradient(1px 1px at 38% 32%, rgba(237,237,243,.4), transparent), radial-gradient(1px 1px at 88% 38%, rgba(237,237,243,.35), transparent), radial-gradient(1px 1px at 58% 8%, rgba(237,237,243,.5), transparent), radial-gradient(1px 1px at 24% 44%, rgba(237,237,243,.3), transparent)',
        }}
      />

      {/* Sky glow: cool indigo at the horizon with a faint warm dawn to one side. */}
      <motion.div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(70% 55% at 50% 100%, rgba(82,102,235,0.42), transparent 70%), radial-gradient(35% 30% at 74% 92%, rgba(255,178,128,0.16), transparent 70%), radial-gradient(30% 25% at 24% 96%, rgba(140,120,255,0.18), transparent 70%)',
        }}
        animate={reduce ? undefined : { opacity: [0.8, 1] }}
        transition={loop(6)}
      />

      {/* Light rays fanning up from the horizon. */}
      <motion.div
        className="absolute left-1/2 aspect-square w-[220vmax] -translate-x-1/2 [mask-image:radial-gradient(closest-side,black_12%,transparent_70%)]"
        style={{
          bottom: compact ? '-110vmax' : '-104vmax',
          background: 'repeating-conic-gradient(from 0deg at 50% 50%, rgba(196,203,255,0.075) 0deg 0.9deg, transparent 0.9deg 6.5deg)',
        }}
        animate={reduce ? undefined : { rotate: [-3, 3], opacity: [0.65, 1] }}
        transition={loop(18)}
      />

      {/* The planet: a vast dark disc whose rim catches the light. */}
      <motion.div
        className="absolute left-1/2 aspect-square rounded-full"
        style={{
          width: compact ? '260vw' : '220vw',
          top: compact ? '78%' : '72%',
          x: '-50%',
          background: 'radial-gradient(closest-side at 50% 0%, #2b2d4a 0%, #1b1b28 22%, #171721 45%)',
          boxShadow: '0 -1px 0 rgba(222,226,255,0.55), 0 -24px 80px 4px rgba(110,124,255,0.35), 0 -80px 200px 40px rgba(82,102,235,0.18)',
        }}
        initial={{ y: reduce ? 0 : 80, opacity: reduce ? 1 : 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 1.6, ease: EASE_OUT }}
      />

      <div className="grain absolute inset-0 opacity-[0.07] mix-blend-soft-light" />
    </div>
  )
}

const reveal = {
  hidden: { opacity: 0, y: 16 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: 0.08 * i, duration: 0.8, ease: EASE_OUT } }),
}

/** Fade-up on first view (or immediately for above-the-fold content). */
export function Reveal({ children, i = 0, className, now = false }: { children: ReactNode; i?: number; className?: string; now?: boolean }) {
  return (
    <motion.div
      className={className}
      variants={reveal}
      custom={i}
      initial="hidden"
      {...(now ? { animate: 'visible' } : { whileInView: 'visible', viewport: { once: true, margin: '-80px' } })}
    >
      {children}
    </motion.div>
  )
}

/** Dark page hero for inner pages: eyebrow, medium-weight display headline and sub-copy. */
export function PageHero({ eyebrow, title, children, actions }: { eyebrow: string; title: ReactNode; children?: ReactNode; actions?: ReactNode }) {
  return (
    <section data-nav-theme="dark" className="relative isolate overflow-hidden text-mist">
      <HorizonBackdrop compact />
      <div className="relative mx-auto max-w-[1320px] px-5 pt-40 pb-28 sm:px-8 sm:pt-48 sm:pb-36">
        <Reveal now>
          <p className="eyebrow text-mist-3">{eyebrow}</p>
        </Reveal>
        <Reveal now i={1}>
          <h1 className="display mt-5 max-w-4xl text-[2.25rem] leading-[1.1] text-mist sm:leading-[1.04] sm:text-6xl lg:text-[4.25rem]">{title}</h1>
        </Reveal>
        {children && (
          <Reveal now i={2}>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-mist-2 sm:text-xl">{children}</p>
          </Reveal>
        )}
        {actions && (
          <Reveal now i={3}>
            <div className="mt-9 flex flex-wrap gap-3">{actions}</div>
          </Reveal>
        )}
      </div>
    </section>
  )
}

/** Section heading in the editorial cadence: small muted eyebrow, medium display title, sub-copy. */
export function SectionHead({ eyebrow, title, children, dark = false, className }: { eyebrow?: string; title: ReactNode; children?: ReactNode; dark?: boolean; className?: string }) {
  return (
    <Reveal className={cn('max-w-3xl', className)}>
      {eyebrow && <p className={cn('eyebrow', dark ? 'text-mist-3' : 'text-ink-2')}>{eyebrow}</p>}
      <h2 className={cn('display mt-4 text-[2rem] sm:text-[2.75rem]', dark ? 'text-mist' : 'text-ink')}>{title}</h2>
      {children && <p className={cn('mt-5 text-lg leading-relaxed', dark ? 'text-mist-2' : 'text-ink-2')}>{children}</p>}
    </Reveal>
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
