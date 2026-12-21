import { useState } from 'react'
import { cn } from 'cn'
import { FOCUS, Heading, Section } from '../how-it-works/kit'
import { Reveal } from '../parts'
import { Card, Stack } from './kit'

/** One milestone's shared history, in the words both sides would use. */
const STEPS = [
  {
    who: 'Aarav Mehta',
    role: 'Client',
    side: 'Client',
    what: 'Locked ₹25,000 in escrow',
    proves: 'Aarav locked ₹25,000 in escrow before work started. Priya could see the funds were secured.',
  },
  {
    who: 'Priya Nair',
    role: 'Freelancer',
    side: 'Freelancer',
    what: 'Uploaded final logo files',
    proves: 'Priya uploaded the final logo files. The exact files she delivered are sealed so neither side can swap them later.',
  },
  {
    who: 'Aarav Mehta',
    role: 'Client',
    side: 'Client',
    what: 'Asked for a dispute review',
    proves: 'Aarav asked for a review before releasing payment. Funds stayed safely frozen until resolved.',
  },
  {
    who: 'Rohan Kulkarni',
    role: 'Reviewer',
    side: 'Neutral reviewer',
    what: 'Reviewed history & decided dispute',
    proves: 'Rohan reviewed the locked files and full history, then recorded the final decision.',
  },
] as const

const num = (i: number) => String(i + 1).padStart(2, '0')

export function AuditTrail() {
  // The visitor moves through the steps; nothing changes while they read.
  const [index, setIndex] = useState(0)
  return (
    <Section id="audit">
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Heading title="Every step stays on record.">From funding to final review, both sides see the exact same timeline—and nobody can rewrite it later.</Heading>
          <Reveal i={1}>
            {/* Every step's text sits in one grid cell, so the block is as tall as the longest and switching never moves the page. */}
            <Stack index={index} className="mt-6 border-t border-white/[0.07] pt-5">
              {STEPS.map((s, i) => (
                <div key={i} id={i === index ? 'audit-detail' : undefined} aria-live={i === index ? 'polite' : undefined}>
                  <p className="text-xs font-medium tracking-wider text-zinc-500 uppercase tabular-nums">
                    Step {num(i)} · {s.side}
                  </p>
                  <p className="mt-2 text-[15px] leading-6 text-pretty text-zinc-200">{s.proves}</p>
                </div>
              ))}
            </Stack>
            <p className="mt-5 text-xs text-zinc-500">Saved permanently · Visible to both client and freelancer</p>
          </Reveal>
        </div>

        <Reveal i={1} className="lg:col-span-7">
          <Card className="overflow-hidden p-0 sm:p-0">
            <div className="relative flex items-baseline justify-between gap-4 border-b border-white/[0.07] px-5 py-4 sm:px-6">
              <p className="text-sm font-medium text-white tabular-nums">Logo & identity · ₹25,000</p>
              <p className="text-xs text-zinc-500">Shared history</p>
            </div>
            <ol className="relative">
              {STEPS.map((s, i) => {
                const on = i === index
                return (
                  <li key={i} className="relative border-b border-white/[0.07] last:border-b-0">
                    <button
                      type="button"
                      aria-pressed={on}
                      aria-controls="audit-detail"
                      onClick={() => setIndex(i)}
                      className={cn(
                        'grid w-full grid-cols-[2.5rem_minmax(0,1fr)] items-baseline gap-x-3 px-5 py-4 text-left transition-colors duration-150 sm:px-6',
                        FOCUS,
                        'focus-visible:ring-inset',
                        on ? 'bg-white/[0.03]' : 'hover:bg-white/[0.02]',
                      )}
                    >
                      <span className={cn('font-mono text-xs tabular-nums transition-colors duration-150', on ? 'text-indigo-300' : 'text-zinc-500')}>{num(i)}</span>
                      <span className="min-w-0">
                        <span className="block text-[15px] leading-6">
                          <span className={cn('font-medium transition-colors duration-150', on ? 'text-white' : 'text-zinc-300')}>{s.who}</span>
                          <span className="ml-2 text-xs text-zinc-500">{s.role}</span>
                        </span>
                        <span className="block text-sm leading-5 text-zinc-400">{s.what}</span>
                      </span>
                    </button>
                    {on && <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-0.5 bg-indigo-400" />}
                  </li>
                )
              })}
            </ol>
          </Card>
        </Reveal>
      </div>
    </Section>
  )
}
