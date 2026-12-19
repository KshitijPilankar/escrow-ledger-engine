import { lazy, Suspense, useState } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Play } from 'lucide-react'
import { cn } from 'cn'
import { formatInr } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { Bento } from './home/Bento'
import { ProductShowcase } from './home/ProductShowcase'
import { SecurityBand } from './home/SecurityBand'
import { HorizonBackdrop, LightBand, Reveal } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

// The film's code loads when someone reaches for it, not with the landing page.
const loadFilm = () => import('./FilmModal')
const FilmModal = lazy(loadFilm)

/** A slim, frosted window of the workspace that rises out of the horizon. */
function HeroWindow() {
  const rows = [
    { t: 'Discovery & moodboard', s: 'Released', c: 'bg-emerald-400' },
    { t: 'Logo & identity system', s: 'In review · 41h', c: 'bg-[#8b98ff]' },
    { t: 'Brand guidelines', s: 'Locked', c: 'bg-mist-2' },
  ]
  return (
    <div className="mx-auto w-full max-w-3xl rounded-t-2xl border border-b-0 border-white/12 bg-[rgba(30,30,42,0.72)] p-4 shadow-[0_-30px_80px_-30px_rgba(82,102,235,0.5)] backdrop-blur-xl sm:p-6">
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
        'group inline-flex h-11 items-center gap-2.5 rounded-full border border-white/15 bg-[rgba(23,23,33,0.55)] py-1 pr-5 pl-1.5 text-[14px] text-mist backdrop-blur-xl transition-colors outline-none hover:bg-[rgba(23,23,33,0.75)] focus-visible:ring-3 focus-visible:ring-ring/60',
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

  return (
    <section data-nav-theme="dark" className="relative isolate flex min-h-[max(100svh,720px)] flex-col overflow-hidden text-mist">
      <HorizonBackdrop />
      <motion.div style={{ y: lift, opacity: fade }} className="relative mx-auto flex w-full max-w-[1320px] flex-1 flex-col items-center px-5 pt-36 text-center sm:px-8 sm:pt-44">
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
            <PillLink to="/how-it-works#simulator" tone="glass" size="lg">
              Try live demo
            </PillLink>
          </div>
          {/* In the flow until the floating one has clear space beside the product window. */}
          <FilmButton onClick={onFilm} className="mt-4 xl:hidden" />
        </Reveal>
      </motion.div>

      <motion.div
        className="relative mt-16 px-5 sm:px-8"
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
    </section>
  )
}

function ClosingCta() {
  const { user } = useSession()
  return (
    <LightBand>
      <div className="grid gap-8 lg:grid-cols-2">
        <Reveal className="flex min-h-[320px] flex-col justify-between rounded-xl bg-alabaster-2 p-8 sm:p-10">
          <div>
            <p className="eyebrow text-ink-2">For clients</p>
            <h2 className="display mt-4 text-[2rem] text-ink sm:text-[2.5rem]">Pay for finished work, not promises.</h2>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <PillLink to={user ? '/contracts' : '/register'} size="lg">
              {user ? 'Open contracts' : 'Start a protected payment'}
            </PillLink>
            <PillLink to="/calculator" tone="outline" size="lg">
              Plan milestones
            </PillLink>
          </div>
        </Reveal>
        <Reveal i={1} className="flex min-h-[320px] flex-col justify-between rounded-xl bg-obsidian p-8 text-mist sm:p-10">
          <div>
            <p className="eyebrow text-mist-3">For freelancers</p>
            <h2 className="display mt-4 text-[2rem] text-mist sm:text-[2.5rem]">See the money before you start.</h2>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <PillLink to={user ? '/dashboard' : '/register'} tone="glass" size="lg">
              {user ? 'Open workspace' : 'Create a free account'}
            </PillLink>
            <PillLink to="/how-it-works" tone="glass" size="lg">
              How it works
            </PillLink>
          </div>
        </Reveal>
      </div>
    </LightBand>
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
