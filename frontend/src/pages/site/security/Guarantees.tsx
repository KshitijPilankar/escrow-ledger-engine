import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { cn } from 'cn'
import { FOCUS } from '../how-it-works/kit'
import { Card, Stack, Status, useAutoStep } from './kit'

/** How long each guarantee stays up. */
const HOLD = 4000

const MONO = 'font-mono text-[13px] text-zinc-300'

/** A label on the left, its value on the right, on a hairline. */
function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-white/[0.07] py-2.5 text-sm">
      <span className="text-zinc-400">{label}</span>
      <span className="text-right font-medium text-zinc-100 tabular-nums">{children}</span>
    </div>
  )
}

/** Fifty marks, one of them paid. */
function Fifty() {
  return (
    <div aria-hidden className="flex h-10 items-stretch gap-[3px]">
      {Array.from({ length: 50 }, (_, i) => (
        <span key={i} className={cn('min-w-0 flex-1 rounded-[2px]', i === 0 ? 'bg-emerald-500' : 'bg-white/[0.12]')} />
      ))}
    </div>
  )
}

function Side({ label, color }: { label: string; color: string }) {
  return (
    <div>
      <p className="flex items-baseline justify-between gap-4 text-sm">
        <span className="text-zinc-400">{label}</span>
        <span className="font-medium text-zinc-100 tabular-nums">₹1,35,000</span>
      </p>
      <span aria-hidden className={cn('mt-2 block h-1.5 rounded-full', color)} />
    </div>
  )
}

const GUARANTEES: readonly { tab: string; title: string; figure: ReactNode; proof: ReactNode; status: string }[] = [
  {
    tab: 'Lock',
    title: 'One payment per milestone',
    figure: (
      <>
        1 paid <span className="text-zinc-400">· 49 blocked</span>
      </>
    ),
    proof: (
      <>
        <p className="mb-3 text-sm text-zinc-400">50 simultaneous clicks on one milestone</p>
        <Fifty />
      </>
    ),
    status: 'Verified by a 50-request test',
  },
  {
    tab: 'Balance',
    title: 'Zero-drift double entry',
    figure: '₹0 drift',
    proof: (
      <div className="space-y-4">
        <Side label="Total debits" color="bg-rose-400" />
        <Side label="Total credits" color="bg-emerald-500" />
      </div>
    ),
    status: 'Debits equal credits',
  },
  {
    tab: 'Replay',
    title: 'Safe network retries',
    figure: '₹0 double charge',
    proof: (
      <div className="border-t border-white/[0.07]">
        <Line label="First try">Paid, connection dropped</Line>
        <Line label="Second try">Original receipt replayed</Line>
      </div>
    ),
    status: 'Same request, same answer',
  },
  {
    tab: 'Audit',
    title: 'Sealed history',
    figure: 'Who, what and when',
    proof: (
      <div className="border-t border-white/[0.07]">
        <Line label="SHA-256 file fingerprint">
          <span className={MONO}>a9f4…c82e</span>
        </Line>
        <Line label="Actor and timestamp">Priya Nair, 14:47</Line>
      </div>
    ),
    status: 'Locked in the same transaction',
  },
]

/** The four promises of the page, one after the other. Each one has its own section or drawer entry below. */
export function Guarantees() {
  const { ref, index, pick, progress, bind } = useAutoStep(GUARANTEES.length, HOLD)
  return (
    <Card ref={ref} {...bind} data-hero-card>
      <div className="relative">
        <Stack index={index}>
          {GUARANTEES.map((g) => (
            <div key={g.tab} className="flex h-full flex-col">
              <p className="text-sm text-zinc-400">{g.title}</p>
              <p className="mt-1.5 text-[1.75rem] leading-9 font-semibold tracking-tight text-white tabular-nums sm:text-4xl sm:leading-11">{g.figure}</p>
              <div className="mt-6 flex min-h-[92px] flex-col justify-end">{g.proof}</div>
              <Status tone="emerald" className="mt-5">
                {g.status}
              </Status>
            </div>
          ))}
        </Stack>

        <div role="group" aria-label="Security guarantees" className="mt-6 -mb-2 grid grid-cols-4 gap-2 sm:gap-3">
          {GUARANTEES.map((g, i) => {
            const on = i === index
            return (
              <button
                key={g.tab}
                type="button"
                aria-pressed={on}
                onClick={() => pick(i)}
                className={cn('relative h-12 border-t border-white/[0.1] text-left text-sm font-medium transition-colors duration-150', FOCUS, on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
              >
                <span className="hidden font-normal text-zinc-400 tabular-nums sm:inline">0{i + 1} </span>
                {g.tab}
                {on && <motion.span aria-hidden data-progress style={{ scaleX: progress }} className="absolute inset-x-0 -top-px h-0.5 origin-left bg-indigo-400" />}
              </button>
            )
          })}
        </div>
      </div>
    </Card>
  )
}
