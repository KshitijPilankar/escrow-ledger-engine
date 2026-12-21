import { useId, useState, type KeyboardEvent } from 'react'
import { motion } from 'framer-motion'
import { cn } from 'cn'
import { GLIDE } from '@/lib/motion'
import { FOCUS, Heading, Section } from '../how-it-works/kit'
import { Race } from './Race'
import { Retry } from './Retry'

const MODES = ['50 clicks at once', 'Dropped connection retry'] as const

/** Both ways a payment could be asked for twice, in one place. */
export function DuplicateStudio() {
  const id = useId()
  const [mode, setMode] = useState(0)

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = { ArrowRight: 1 - mode, ArrowLeft: 1 - mode, Home: 0, End: 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setMode(next)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <Section id="duplicates">
      <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <Heading title="One milestone, one payment.">Whether fifty clicks land at the same millisecond or a bad connection retries twice, the money moves exactly once.</Heading>
        {/* `isolate` and no z-index on the buttons: the pill (z-0) stays behind both labels (z-10) while it slides. */}
        <div role="tablist" aria-label="Ways to ask twice" onKeyDown={onKeyDown} className="relative isolate grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#101015] p-1 lg:w-[26rem]">
          {MODES.map((label, i) => {
            const on = i === mode
            return (
              <button
                key={label}
                type="button"
                role="tab"
                id={`${id}-tab-${i}`}
                aria-selected={on}
                aria-controls={`${id}-panel-${i}`}
                tabIndex={on ? 0 : -1}
                onClick={() => setMode(i)}
                className={cn('relative flex min-h-11 items-center justify-center rounded-lg px-2 py-1.5 text-center text-sm leading-5 font-medium text-balance transition-colors duration-150 sm:min-h-10', FOCUS, on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
              >
                {on && <motion.span layoutId={`${id}-pill`} layoutDependency={mode} transition={GLIDE} className="absolute inset-0 z-0 border border-white/[0.1] bg-[#24242E]" style={{ borderRadius: 8 }} aria-hidden />}
                <span className="relative z-10">{label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Both panels share one grid cell, so the section is as tall as the taller one and switching moves nothing. */}
      <div className="mt-10 grid grid-cols-[minmax(0,1fr)]">
        {MODES.map((label, i) => (
          <div
            key={label}
            role="tabpanel"
            id={`${id}-panel-${i}`}
            aria-labelledby={`${id}-tab-${i}`}
            inert={i !== mode}
            className={cn('flex min-w-0 [grid-area:1/1]', i === mode ? 'visible opacity-100 transition-opacity duration-200' : 'invisible opacity-0')}
          >
            {i === 0 ? <Race /> : <Retry active={mode === 1} />}
          </div>
        ))}
      </div>
    </Section>
  )
}
