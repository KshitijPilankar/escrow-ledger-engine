import { Link } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { cn } from 'cn'
import { VaultPerimeterCanvas } from '@/components/VaultPerimeterCanvas'
import { Arrow, COLUMN, Section } from './how-it-works/kit'
import { Reveal } from './parts'
import { AuditTrail } from './security/AuditTrail'
import { DuplicateStudio } from './security/DuplicateStudio'
import { Card, PRIMARY, SECONDARY } from './security/kit'
import { Ledger } from './security/Ledger'
import { SecurityFilm } from './security/SecurityFilm'

// Same ground as How it works: #0B0B0F throughout, #101015 cards with hairline borders, sections split by hairlines.

function Actions({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      <Link to="/inspector" className={PRIMARY}>
        Open the inspector <Arrow />
      </Link>
      <Link to="/how-it-works" className={SECONDARY}>
        How escrow works
      </Link>
    </div>
  )
}

function Hero() {
  return (
    <section data-nav-theme="dark" className="relative isolate overflow-hidden">
      <VaultPerimeterCanvas className="-z-10" />
      <div className={cn(COLUMN, 'grid grid-cols-[minmax(0,1fr)] items-center gap-12 pt-28 pb-16 sm:pt-36 lg:min-h-[min(100svh,860px)] lg:grid-cols-12 lg:gap-10 lg:pt-24 lg:pb-12')}>
        <div className="lg:col-span-5">
          <Reveal now>
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance text-white sm:text-5xl">How your money stays safe.</h1>
          </Reveal>
          <Reveal now i={1}>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-pretty text-zinc-400">Each payment happens once, every rupee can be traced, and nobody can change the record afterwards.</p>
          </Reveal>
          <Reveal now i={2}>
            <Actions className="mt-7" />
          </Reveal>
        </div>
        <Reveal now i={2} className="lg:col-span-7 lg:pl-6">
          <SecurityFilm />
        </Reveal>
      </div>
    </section>
  )
}

function Closing() {
  return (
    <Section>
      <Reveal>
        <Card className="p-8 sm:p-10">
          <div className="relative grid grid-cols-[minmax(0,1fr)] items-end gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-12">
            <div className="max-w-2xl">
              <h2 className="text-3xl leading-[1.12] font-semibold tracking-tight text-balance text-white sm:text-4xl">See the books balance for yourself.</h2>
              <p className="mt-4 text-base leading-relaxed text-pretty text-zinc-400">
                The Ledger Inspector shows every account, where each rupee came from, and the full history of changes. Payments are simulated; no real money moves.
              </p>
            </div>
            <Actions />
          </div>
        </Card>
      </Reveal>
    </Section>
  )
}

export default function SecurityPage() {
  return (
    <MotionConfig reducedMotion="user">
      <div className="dark bg-[#0B0B0F] text-zinc-100 [color-scheme:dark]">
        <Hero />
        <DuplicateStudio />
        <Ledger />
        <AuditTrail />
        <Closing />
      </div>
    </MotionConfig>
  )
}
