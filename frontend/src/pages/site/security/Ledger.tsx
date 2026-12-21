import { useLayoutEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import { Check } from 'lucide-react'
import { cn } from 'cn'
import { Heading, Section } from '../how-it-works/kit'
import { Reveal } from '../parts'
import { rupees } from '../calculator/plan'
import { Card, PRIMARY, QUIET } from './kit'

const PAYMENTS = [
  { title: 'Logo & identity', amount: 25_000, out: 'Client’s payment', in: 'Escrow' },
  { title: 'Brand guidelines', amount: 25_000, out: 'Client’s payment', in: 'Escrow' },
  { title: 'Release to freelancer', amount: 25_000, out: 'Escrow', in: 'Priya’s wallet' },
] as const

const SIDES = [
  { key: 'out', label: 'OUT', sign: '−', tone: 'text-rose-400' },
  { key: 'in', label: 'IN', sign: '+', tone: 'text-emerald-400' },
] as const

/** Counts to its next value in 200ms, in whole ₹500 steps, so it never shows a stray figure like ₹70,003. */
function Total({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)
  const reduce = useReducedMotion()
  useLayoutEffect(() => {
    const show = (n: number) => {
      shown.current = n
      if (el.current) el.current.textContent = rupees(Math.round(n / 500) * 500)
    }
    if (reduce) return show(value)
    const run = animate(shown.current, value, { duration: 0.2, ease: 'easeOut', onUpdate: show })
    return () => run.stop()
  }, [value, reduce])
  return (
    <span ref={el} className={cn('tabular-nums', className)}>
      {rupees(value)}
    </span>
  )
}

export function Ledger() {
  const [posted, setPosted] = useState(1)
  const total = PAYMENTS.slice(0, posted).reduce((sum, p) => sum + p.amount, 0)
  const done = posted === PAYMENTS.length
  return (
    <Section id="ledger">
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Heading title="What goes out always equals what comes in.">Every rupee that leaves one account arrives in another, in the same step. The full path of your money stays visible from the day it is locked.</Heading>
          <Reveal i={1}>
            <div className="mt-7 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => setPosted((n) => (n === PAYMENTS.length ? 1 : n + 1))} className={PRIMARY}>
                {done ? 'Replay' : 'Next payment'}
              </button>
              {/* Only useful midway: step 1 has nothing to undo and Replay already covers step 3. It keeps its space either way. */}
              <button type="button" onClick={() => setPosted(1)} disabled={posted !== 2} className={cn(QUIET, posted !== 2 && 'invisible')}>
                Reset
              </button>
            </div>
            <p className="mt-5 text-[13px] leading-5 text-zinc-400">Every entry is permanent · Never edited</p>
          </Reveal>
        </div>

        <Reveal i={1} className="lg:col-span-7">
          <Card data-ledger={posted}>
            <ol className="-mt-5 sm:-mt-6">
              {PAYMENTS.map((p, i) => {
                const on = i < posted
                return (
                  <li key={p.title} className="border-b border-white/[0.07] py-4 last:border-b-0">
                    <p className="flex items-baseline justify-between gap-3">
                      <span className={cn('text-[15px] leading-6 font-medium transition-colors duration-200', on ? 'text-white' : 'text-zinc-500')}>{p.title}</span>
                      <span className={cn('text-xs text-zinc-600 transition-opacity duration-200', on && 'opacity-0')} aria-hidden={on}>
                        Not posted yet
                      </span>
                    </p>
                    {/* Unposted rows stay in place, muted, so posting changes colour and never height. */}
                    <div className="mt-1.5 space-y-1">
                      {SIDES.map((side) => (
                        <p key={side.key} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-baseline gap-x-2 text-sm leading-6">
                          <span className={cn('w-8 font-mono text-[11px] font-medium tracking-wider uppercase transition-colors duration-200', on ? side.tone : 'text-zinc-700')}>{side.label}</span>
                          <span className={cn('truncate transition-colors duration-200', on ? 'text-zinc-400' : 'text-zinc-600')}>{p[side.key]}</span>
                          <span className={cn('font-medium tabular-nums transition-colors duration-200', on ? 'text-zinc-100' : 'text-zinc-600')}>
                            {side.sign}
                            {rupees(p.amount)}
                          </span>
                        </p>
                      ))}
                    </div>
                  </li>
                )
              })}
            </ol>

            <div className="mt-4 border-t border-white/[0.08] pt-4">
              <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
                <div>
                  <p className="text-xs text-zinc-400">Total out</p>
                  <Total value={total} className="mt-1 block text-xl leading-7 font-semibold tracking-tight text-white sm:text-2xl sm:leading-8" />
                </div>
                <span aria-hidden className="pb-0.5 text-lg leading-7 text-zinc-600 sm:leading-8">
                  =
                </span>
                <div className="text-right">
                  <p className="text-xs text-zinc-400">Total in</p>
                  <Total value={total} className="mt-1 block text-xl leading-7 font-semibold tracking-tight text-white sm:text-2xl sm:leading-8" />
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                <p className="flex items-center gap-1 font-medium text-emerald-400">
                  <Check className="size-3.5" strokeWidth={2.25} aria-hidden /> Books balanced · ₹0 drift
                </p>
                <p aria-hidden className="text-zinc-500 tabular-nums">
                  {posted} of {PAYMENTS.length}
                </p>
              </div>
              <p role="status" className="sr-only">
                {posted} of {PAYMENTS.length} payments posted. {rupees(total)} out, {rupees(total)} in.
              </p>
            </div>
          </Card>
        </Reveal>
      </div>
    </Section>
  )
}
