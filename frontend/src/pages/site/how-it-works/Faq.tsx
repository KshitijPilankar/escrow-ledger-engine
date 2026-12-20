import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion, type Transition } from 'framer-motion'
import { Plus } from 'lucide-react'
import { cn } from 'cn'
import { useDevMode } from '@/lib/dev'
import { Reveal } from '../parts'
import { Arrow, BUTTON, FOCUS, Heading, Section, toSimulator } from './kit'

const FAQ = [
  ['Is this real money?', 'No. Payments are simulated. Amounts are shown in Indian rupees, but no bank, card or UPI account is ever charged.'],
  ['What if the client never reviews my work?', 'After you upload, the client has a review window (72 hours by default). If they neither approve nor ask for changes in that time, the payment is released to you automatically.'],
  ['What if the freelancer never delivers?', 'The money stays locked in escrow. Once the due date has passed by more than 48 hours, the client can reclaim it back to their wallet.'],
  ['Can the client keep asking for changes?', 'No. A client can ask for changes twice per milestone. After that, they approve or raise a dispute.'],
  ['Who decides a dispute?', 'A neutral arbitrator reads both sides and the delivered file, then either releases the money to the freelancer or refunds the client. The money stays locked until then.'],
  ['Can a double click or a bad network pay twice?', 'No. A repeat is ignored and only one payment is made.'],
] as const

/** Firm spring: it settles without passing the final height, so the questions below never bounce. */
const OPEN: Transition = { type: 'spring', stiffness: 380, damping: 40, opacity: { duration: 0.2 } }

function Question({ id, q, a, open, onToggle }: { id: string; q: string; a: string; open: boolean; onToggle: () => void }) {
  const reduce = useReducedMotion()
  return (
    <div className="relative border-b border-white/[0.07]">
      <span aria-hidden className={cn('absolute inset-y-0 left-0 w-0.5 origin-top bg-indigo-400 transition-[scale] duration-200 ease-out', open ? 'scale-y-100' : 'scale-y-0')} />
      <h3>
        <button
          type="button"
          id={`${id}-q`}
          aria-expanded={open}
          aria-controls={`${id}-a`}
          onClick={onToggle}
          className={cn(
            'flex w-full items-center justify-between gap-4 px-4 py-5 text-left font-sans text-base font-medium tracking-normal transition-colors duration-150 hover:bg-white/[0.02] hover:text-white sm:px-5',
            FOCUS,
            open ? 'text-white' : 'text-zinc-100',
          )}
        >
          {q}
          <Plus className={cn('size-4 shrink-0 transition-[rotate,color] duration-200 ease-out', open ? 'rotate-45 text-indigo-300' : 'text-zinc-400')} aria-hidden />
        </button>
      </h3>
      <motion.div
        id={`${id}-a`}
        role="region"
        aria-labelledby={`${id}-q`}
        inert={!open}
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={reduce ? { duration: 0 } : OPEN}
        className="overflow-hidden"
      >
        <p className="max-w-2xl px-4 pb-5 text-[15px] leading-relaxed text-pretty text-zinc-400 sm:px-5">{a}</p>
      </motion.div>
    </div>
  )
}

export function Faq() {
  // The demo accounts exist only under the dev profile. Anywhere else the live demo is the simulator above.
  const demoAccounts = useDevMode({ probe: false })
  const [open, setOpen] = useState<number | null>(0)
  const demo = 'Try live demo'
  const demoClass = cn('inline-flex h-11 items-center rounded-lg px-2 text-sm font-medium text-zinc-300 underline decoration-white/20 underline-offset-4 transition-colors hover:text-white', FOCUS)
  return (
    <Section id="faq">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <Heading title="Plain answers." />
          <Reveal i={1} className="mt-7">
            <div className="flex flex-wrap items-center gap-3">
              <Link to="/register" className={cn(BUTTON, 'relative isolate overflow-hidden bg-indigo-600 text-white hover:bg-indigo-600')}>
                {/* One soft pass of light per hover, behind the label. */}
                <span
                  aria-hidden
                  className="absolute inset-y-0 left-0 -z-10 w-1/2 -translate-x-full bg-linear-to-r from-transparent via-white/[0.14] to-transparent group-hover:translate-x-[220%] group-hover:transition-[translate] group-hover:duration-700 group-hover:ease-out motion-reduce:hidden"
                />
                Create a free account <Arrow />
              </Link>
              {demoAccounts ? (
                <Link to="/demo" className={demoClass}>
                  {demo}
                </Link>
              ) : (
                <a href="#simulator" onClick={toSimulator} className={demoClass}>
                  {demo}
                </a>
              )}
            </div>
            <p className="mt-5 text-[13px] leading-5 text-zinc-400">
              Want to see the money move?{' '}
              <a href="#simulator" onClick={toSimulator} className={cn('inline-block rounded-sm text-zinc-200 underline decoration-white/20 underline-offset-4 transition-colors hover:text-white', FOCUS)}>
                Jump back to the simulator ↑
              </a>
            </p>
          </Reveal>
        </div>
        <div className="border-t border-white/[0.07]">
          {FAQ.map(([q, a], i) => (
            <Question key={q} id={`faq-${i}`} q={q} a={a} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
          ))}
        </div>
      </div>
    </Section>
  )
}
