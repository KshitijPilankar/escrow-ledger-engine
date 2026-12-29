import { lazy, Suspense, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Play } from 'lucide-react'
import { cn } from 'cn'
import { HorizonRaysCanvas } from '@/components/HorizonRaysCanvas'
import { formatInr } from '@/lib/api'
import { useMedia } from '@/lib/use-media'
import { Bento } from './home/Bento'
import { ClosingCta } from './home/ClosingCta'
import { LaunchFilm } from './home/LaunchFilm'
import { ProductShowcase } from './home/ProductShowcase'
import { SecurityBand } from './home/SecurityBand'
import { Reveal } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

// The film's code loads when someone reaches for it, not with the landing page.
const loadFilm = () => import('./FilmModal')
const FilmModal = lazy(loadFilm)

/**
 * The sky behind the hero: the WebGL horizon, a soft dark pool that keeps the headline crisp, and a fade
 * into #0B0B0F, the colour the next section starts from. The whole sky fades in over the page's own ground.
 */
function HeroSky() {
  const reduce = useReducedMotion()
  // The product window is taller on phones, where its two cards stack; the crown stays just above it.
  const wide = useMedia('(min-width: 640px)')
  return (
    <motion.div
      className="pointer-events-none absolute inset-0 z-0"
      initial={{ opacity: reduce ? 1 : 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
      aria-hidden
    >
      <HorizonRaysCanvas apex={wide ? 250 : 360} />
      <div className="absolute inset-0 bg-[radial-gradient(44rem_20rem_at_50%_22rem,rgba(11,11,15,0.6),rgba(11,11,15,0.34)_45%,transparent)]" />
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-b from-transparent to-[#0B0B0F]" />
    </motion.div>
  )
}

/** A slim, frosted window of the workspace that rises out of the horizon. */
function HeroWindow() {
  const rows = [
    { t: 'Discovery & moodboard', s: 'Released', c: 'bg-emerald-400' },
    { t: 'Logo & identity system', s: 'In review · 41h', c: 'bg-[#8b98ff]' },
    { t: 'Brand guidelines', s: 'Locked', c: 'bg-mist-2' },
  ]
  return (
    <div className="mx-auto w-full max-w-3xl rounded-t-2xl border border-b-0 border-white/12 bg-[rgba(22,22,30,0.94)] p-4 shadow-[0_-30px_80px_-30px_rgba(82,102,235,0.28)] sm:p-6">
      <div className="flex items-center gap-1.5 pb-4">
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="size-2.5 rounded-full bg-white/15" />
        <span className="ml-3 truncate text-xs text-mist-3">Brand identity · Aarav Mehta → Priya Nair</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_1.4fr]">
        <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4 text-left">
          <p className="text-xs text-mist-3">Held in escrow</p>
          <p className="mt-1 text-2xl font-medium tracking-[-0.03em] text-mist tabular">{formatInr(5_500_000)}</p>
          <p className="mt-3 text-xs text-mist-3">Released {formatInr(1_500_000)} · fee ₹0.00</p>
        </div>
        <ul className="divide-y divide-white/8 rounded-xl border border-white/8 bg-white/[0.03] px-4 text-left">
          {rows.map((r) => (
            <li key={r.t} className="flex items-center gap-3 py-2.5 text-[13px]">
              <span className={`size-1.5 rounded-full ${r.c}`} />
              <span className="min-w-0 flex-1 truncate text-mist">{r.t}</span>
              <span className="text-mist-3">{r.s}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function FilmButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onPointerEnter={() => void loadFilm()}
      onFocus={() => void loadFilm()}
      className={cn(
        'group inline-flex h-11 items-center gap-2.5 rounded-full border border-white/15 bg-[rgba(23,23,33,0.8)] py-1 pr-5 pl-1.5 text-[14px] text-mist transition-colors outline-none hover:bg-[rgba(34,34,46,0.9)] focus-visible:ring-3 focus-visible:ring-ring/60',
        className,
      )}
    >
      <span className="grid size-8 place-items-center rounded-full bg-mist text-obsidian transition-transform group-hover:scale-105">
        <Play className="size-3.5 fill-current" aria-hidden />
      </span>
      Watch product film
    </button>
  )
}

function Hero({ onFilm }: { onFilm: () => void }) {
  const reduce = useReducedMotion()
  const { scrollY } = useScroll()
  const lift = useTransform(scrollY, [0, 600], [0, reduce ? 0 : -60])
  const fade = useTransform(scrollY, [0, 500], [1, reduce ? 1 : 0.2])
  // The preview card leans back and settles as the page scrolls: depth, not parallax for its own sake.
  const cardY = useTransform(scrollY, [0, 700], [0, reduce ? 0 : -36])
  const cardTilt = useTransform(scrollY, [0, 700], [0, reduce ? 0 : 7])
  const cardScale = useTransform(scrollY, [0, 700], [1, reduce ? 1 : 0.965])
  // The whole hero draws back into a rounded sheet. Identity at rest, so nothing changes before the first scroll.
  const shrink = useTransform(scrollY, [0, 500], [1, 0.97])
  const clip = useTransform(scrollY, [0, 500], ['inset(0px round 0px)', 'inset(0px round 28px)'])

  return (
    <motion.section
      data-nav-theme="dark"
      data-hero
      style={reduce ? undefined : { scale: shrink, clipPath: clip, transformOrigin: '50% 100%' }}
      className="relative isolate flex min-h-[max(100svh,720px)] flex-col overflow-hidden text-mist"
    >
      <HeroSky />
      <motion.div style={{ y: lift, opacity: fade }} className="relative z-10 mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center px-5 pt-36 text-center sm:px-8 sm:pt-44">
        <Reveal now>
          <p className="flex items-center justify-center gap-4 text-xs font-medium tracking-[0.16em] text-mist-2 uppercase">
            <span className="hidden h-px w-10 bg-gradient-to-r from-transparent to-white/25 sm:block" aria-hidden />
            Milestone escrow · India
            <span className="hidden h-px w-10 bg-gradient-to-l from-transparent to-white/25 sm:block" aria-hidden />
          </p>
        </Reveal>
        <Reveal now i={1}>
          <h1 className="display mt-7 max-w-4xl text-[2.75rem] text-mist sm:text-[4.25rem] lg:text-[5.25rem]">Money that waits for the work.</h1>
        </Reveal>
        <Reveal now i={2}>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-mist-2 sm:text-xl">
            The client locks each milestone before work starts. The freelancer delivers. The money moves on approval, or by itself when the review window closes. No one holds
            it but the escrow.
          </p>
        </Reveal>
        <Reveal now i={3}>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <PillLink to="/register" size="lg">
              Start a protected payment <ArrowRight className="size-4" aria-hidden />
            </PillLink>
            {/* No backdrop blur over the live canvas: it would be filtered again on every frame. */}
            <PillLink to="/how-it-works#simulator" tone="glass" size="lg" className="backdrop-blur-none">
              Try live demo
            </PillLink>
          </div>
          {/* In the flow until the floating one has clear space beside the product window. */}
          <FilmButton onClick={onFilm} className="mt-4 xl:hidden" />
        </Reveal>
      </motion.div>

      <motion.div
        className="relative z-10 mt-16 px-5 sm:px-8"
        initial={{ opacity: 0, y: reduce ? 0 : 60 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5, duration: 1.4, ease: EASE_OUT }}
      >
        <motion.div style={{ y: cardY, rotateX: cardTilt, scale: cardScale, transformPerspective: 1400, transformOrigin: '50% 100%' }}>
          <HeroWindow />
        </motion.div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1, duration: 0.8, ease: EASE_OUT }}
        className="absolute right-8 bottom-8 z-10 hidden xl:block"
      >
        <FilmButton onClick={onFilm} />
      </motion.div>
    </motion.section>
  )
}

export default function Home() {
  const [film, setFilm] = useState(false)
  const [wanted, setWanted] = useState(false)
  const openFilm = () => {
    setWanted(true)
    setFilm(true)
  }
  return (
    <>
      <Hero onFilm={openFilm} />
      <LaunchFilm suspended={film} />
      <ProductShowcase />
      <Bento />
      <SecurityBand />
      <ClosingCta />
      {wanted && (
        <Suspense fallback={null}>
          <FilmModal open={film} onOpenChange={setFilm} />
        </Suspense>
      )}
    </>
  )
}
