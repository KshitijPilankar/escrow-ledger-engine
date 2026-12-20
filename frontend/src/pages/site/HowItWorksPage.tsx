import { Link } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { cn } from 'cn'
import { LedgerFlowCanvas } from '@/components/LedgerFlowCanvas'
import { EscrowSimulator } from './EscrowSimulator'
import { EngineCard } from './how-it-works/EngineCard'
import { Explainer } from './how-it-works/Explainer'
import { Faq } from './how-it-works/Faq'
import { Arrow, BUTTON, COLUMN, Heading, Section, toSimulator } from './how-it-works/kit'
import { Roles } from './how-it-works/Roles'
import { Rules } from './how-it-works/Rules'
import { Reveal } from './parts'

// The whole page sits on one #0B0B0F ground. Cards are #101015 with hairline borders; sections are split by hairlines.

const PRIMARY = cn(BUTTON, 'bg-indigo-600 text-white hover:bg-indigo-500')
const SECONDARY = cn(BUTTON, 'border border-white/[0.1] bg-white/[0.03] text-zinc-200 hover:bg-white/[0.07]')

/* ------------------------------------------------------------ hero */

function Hero() {
  return (
    <section data-nav-theme="dark" className="relative isolate overflow-hidden">
      <LedgerFlowCanvas className="-z-10" />
      <div className={cn(COLUMN, 'grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-28 pb-16 sm:pt-36 lg:min-h-[min(100svh,860px)] lg:grid-cols-12 lg:gap-10 lg:pt-24 lg:pb-12')}>
        <div className="lg:col-span-5">
          <Reveal now>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-white sm:text-5xl">Three steps. Nobody has to trust anybody first.</h1>
          </Reveal>
          <Reveal now i={1}>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-pretty text-zinc-400">
              Both sides trust the escrow instead. The client locks, the freelancer delivers, and the money releases on approval or when the 72h review window closes.
            </p>
          </Reveal>
          <Reveal now i={2}>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a href="#simulator" onClick={toSimulator} className={PRIMARY}>
                Run the simulator <Arrow />
              </a>
              <Link to="/calculator" className={SECONDARY}>
                Plan a project
              </Link>
            </div>
          </Reveal>
        </div>
        <Reveal now i={2} className="lg:col-span-7 lg:pl-6">
          <EngineCard />
        </Reveal>
      </div>
    </section>
  )
}

export default function HowItWorksPage() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="dark bg-[#0B0B0F] text-zinc-100 [color-scheme:dark]">
        <Hero />
        <Section id="simulator" first>
          <EscrowSimulator>
            <Heading title="Watch one milestone move, rupee by rupee.">Click through the three steps. The beam shows where the money is, and the record shows what left and what arrived.</Heading>
          </EscrowSimulator>
        </Section>
        <Explainer />
        <Roles />
        <Rules />
        <Faq />
      </div>
    </MotionConfig>
  )
}
