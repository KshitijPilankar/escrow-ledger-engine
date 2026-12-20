import { useCallback, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValue } from 'framer-motion'
import { cn } from 'cn'
import { useDevMode } from '@/lib/dev'
import { Reveal } from '../parts'
import { EscrowExplainerVideo, type ExplainerHandle } from './EscrowExplainerVideo'
import { Arrow, BUTTON, FOCUS, Heading, Section, toSimulator } from './kit'
import { ScenarioExplorer } from './Lifecycle'

const FPS = 30
const FRAMES = 660

/** `frame` is the first one that shows the chapter's card in the film (scripts/escrow-explainer, ENTER in shots.js). */
const CHAPTERS = [
  { frame: 0, title: 'Lock funds', body: 'Client funds milestone into neutral escrow' },
  { frame: 130, title: 'Protected terms', body: '₹45,000 held · 72h review · ₹0 fee' },
  { frame: 250, title: 'Deliver work', body: 'Freelancer uploads & seals deliverable' },
  { frame: 385, title: '72h & Dispute shield', body: 'Auto-releases if silent, or freezes for ruling' },
  { frame: 499, title: 'Approve & settle', body: 'Instant payout, zero commission' },
] as const

/** Same rule as the FAQ: the demo accounts exist only under the dev profile, anywhere else the live demo is the simulator. */
function LiveDemo() {
  const demoAccounts = useDevMode({ probe: false })
  const className = cn(BUTTON, '-ml-3 px-3 text-zinc-200 hover:text-white')
  const label = (
    <>
      Try live demo <Arrow />
    </>
  )
  return demoAccounts ? (
    <Link to="/demo" className={className}>
      {label}
    </Link>
  ) : (
    <a href="#simulator" onClick={toSimulator} className={className}>
      {label}
    </a>
  )
}

/** The film next to its five chapters, which follow the playhead and move it when clicked. Below it, every scenario. */
export function Explainer() {
  const film = useRef<ExplainerHandle>(null)
  const [active, setActive] = useState(0)
  // A motion value, so the line moves every frame without rendering the list.
  const progress = useMotionValue(0)

  const onTimeUpdate = useCallback(
    (seconds: number) => {
      // File timestamps are rounded to the millisecond, so a frame can start a hair early.
      const frame = (seconds + 0.001) * FPS
      const i = CHAPTERS.findLastIndex((c) => c.frame <= frame)
      const start = CHAPTERS[i].frame
      const end = CHAPTERS[i + 1]?.frame ?? FRAMES
      progress.set(Math.min(1, (frame - start) / (end - start)))
      setActive(i)
    },
    [progress],
  )

  return (
    <Section id="explainer">
      {/* On phones the film sits between the headline and the chapters, so it stays in view while they are tapped. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-8 lg:grid-cols-12">
        <Heading title="Every move, start to payout." className="lg:col-span-6 lg:self-end">
          Watch the 22-second flow or click any step to jump straight there.
        </Heading>
        <Reveal i={1} className="lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1">
          <EscrowExplainerVideo ref={film} onTimeUpdate={onTimeUpdate} />
        </Reveal>
        <Reveal i={1} className="lg:col-span-6 lg:self-start">
          <ol className="border-t border-white/[0.07]">
            {CHAPTERS.map((c, i) => (
              <li key={c.title} className="relative border-b border-white/[0.07]">
                <button
                  type="button"
                  // The middle of the frame, so rounding can never land on the one before it.
                  onClick={() => film.current?.seekTo((c.frame + 0.5) / FPS)}
                  aria-current={active === i ? 'step' : undefined}
                  className={cn('group flex w-full items-start justify-between gap-4 py-3 text-left', FOCUS)}
                >
                  <span className="min-w-0">
                    <span className={cn('block text-[15px] leading-6 font-medium transition-colors duration-150', active === i ? 'text-white' : 'text-zinc-300 group-hover:text-white')}>{c.title}</span>
                    <span className={cn('block text-sm leading-5 transition-colors duration-150', active === i ? 'text-zinc-300' : 'text-zinc-400')}>{c.body}</span>
                  </span>
                  <span aria-hidden className={cn('text-[13px] leading-6 tabular-nums transition-colors duration-150', active === i ? 'text-indigo-300' : 'text-zinc-400')}>
                    0{i + 1}
                  </span>
                </button>
                {active === i && <motion.span aria-hidden data-progress style={{ scaleX: progress }} className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-indigo-400" />}
              </li>
            ))}
          </ol>
          <div className="mt-4">
            <LiveDemo />
          </div>
        </Reveal>
      </div>
      <Reveal className="mt-14 border-t border-white/[0.07] pt-12">
        <ScenarioExplorer />
      </Reveal>
    </Section>
  )
}
