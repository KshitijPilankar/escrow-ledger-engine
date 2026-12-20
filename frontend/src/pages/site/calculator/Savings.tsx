import { useState } from 'react'
import { motion } from 'framer-motion'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { Heading, Section } from '../how-it-works/kit'
import { Reveal } from '../parts'
import { EASE_OUT } from '../site-config'
import { Rupees, Segmented } from './controls'
import { feeOn, rupees } from './plan'

const TIERS = [
  { rate: 0, name: 'Milestone Escrow' },
  { rate: 5, name: 'Low-tier marketplace' },
  { rate: 10, name: 'Standard marketplace' },
  { rate: 20, name: 'High-tier marketplace' },
] as const
type Rate = 5 | 10 | 20
const RATES = ([5, 10, 20] as const).map((rate) => ({ value: rate, text: `vs ${rate}%` }))

/** What a fee takes out of the project on screen, next to taking nothing. */
export function Savings({ total }: { total: number }) {
  const [rate, setRate] = useState<Rate>(20)
  return (
    <Section id="savings">
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Heading title="What the freelancer keeps.">
            On a <span className="tabular-nums">{rupees(total)}</span> project, Milestone Escrow takes ₹0. Compare the real take-home against typical marketplace fee tiers.
          </Heading>
          <Reveal i={1} className="mt-8">
            <div onPointerMove={trackPointer} data-savings-card className="group/spot relative rounded-2xl border border-white/[0.08] bg-[#101015] p-5 sm:p-6">
              <Spotlight />
              <div className="relative">
                <Segmented label="Compare with a marketplace fee" options={RATES} value={rate} onChange={setRate} />
                <p className="mt-6 text-5xl leading-none font-semibold tracking-tight text-emerald-400">
                  <Rupees value={feeOn(total, rate)} />
                </p>
                <p className="mt-3 text-sm text-zinc-400">kept by the freelancer on this project</p>
              </div>
            </div>
          </Reveal>
        </div>

        <Reveal i={1} className="lg:col-span-7">
          <ul className="divide-y divide-white/[0.07] overflow-hidden rounded-2xl border border-white/[0.08]">
            {TIERS.map((tier, i) => {
              const fee = feeOn(total, tier.rate)
              const ours = tier.rate === 0
              const on = tier.rate === rate
              return (
                <li key={tier.name} data-tier={tier.rate} data-on={on || undefined} className={cn('px-4 py-4 transition-colors duration-150 sm:px-6 sm:py-5', on && 'bg-white/[0.05]')}>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className={cn('min-w-0 text-sm font-medium transition-colors duration-150', ours || on ? 'text-white' : 'text-zinc-400')}>
                      {tier.name} · {tier.rate}%
                    </span>
                    <Rupees value={total - fee} className={cn('shrink-0 text-lg leading-6 font-semibold transition-colors duration-150', ours || on ? 'text-white' : 'text-zinc-400')} />
                  </div>
                  {/* The track is the part the fee takes. The fill slides over it, so only a transform moves. */}
                  <div aria-hidden className={cn('mt-3 h-2 overflow-hidden rounded-full transition-colors duration-150', ours ? 'bg-white/[0.06]' : on ? 'bg-rose-400/60' : 'bg-rose-400/25')}>
                    <motion.div
                      initial={{ x: '-100%' }}
                      whileInView={{ x: `${-tier.rate}%` }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.9, delay: 0.15 + i * 0.07, ease: EASE_OUT }}
                      className={cn('h-full transition-colors duration-150', ours ? 'bg-indigo-500' : on ? 'bg-zinc-400' : 'bg-zinc-600')}
                    />
                  </div>
                  <p className={cn('mt-2 text-right text-xs leading-5 font-medium tabular-nums transition-colors duration-150', ours ? 'text-emerald-400' : on ? 'text-rose-400' : 'text-zinc-400')}>
                    {ours ? '₹0 fee' : `−${rupees(fee)} fee`}
                  </p>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 text-xs leading-5 text-zinc-400">Comparison rates are illustrative industry fee models, not quotes from any specific platform.</p>
        </Reveal>
      </div>
    </Section>
  )
}
