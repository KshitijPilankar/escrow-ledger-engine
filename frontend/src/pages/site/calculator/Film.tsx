import { useCallback, useRef, useState } from 'react'
import { motion, useMotionValue } from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import { cn } from 'cn'
import { BUTTON, FOCUS, Heading, Section } from '../how-it-works/kit'
import { Reveal } from '../parts'
import { scrollOnClick } from '../site-config'
import { CalculatorVideo, type FilmHandle } from './CalculatorVideo'

const FPS = 30

/** `at` is the second each chapter's card enters the film (ENTER in scripts/calculator-explainer/shots.js). */
const CHAPTERS = [
  { at: 0, title: 'Set project budget', body: 'Choose total value with ₹0 platform fee' },
  { at: 4.2, title: 'Split into milestones', body: 'Equal shares or custom 30 · 40 · 30 weights' },
  { at: 8.8, title: 'Lock on schedule', body: 'Fund each stage only when work starts' },
  { at: 13.8, title: 'Full payout', body: '100% goes to the freelancer, ₹0 commission' },
] as const

/** The first card is already back on screen from here to the end, so the loop has no cut. */
const RETURN = 18.4

/** The film next to its four chapters, which follow the playhead and move it when clicked. */
export function Film() {
  const film = useRef<FilmHandle>(null)
  const [active, setActive] = useState(0)
  // A motion value, so the line moves every frame without rendering the list.
  const progress = useMotionValue(0)

  const onTime = useCallback(
    (seconds: number) => {
      // File timestamps are rounded to the millisecond, so a frame can start a hair early.
      const now = seconds + 0.001 >= RETURN ? 0 : seconds + 0.001
      const i = CHAPTERS.findLastIndex((c) => c.at <= now)
      const start = CHAPTERS[i].at
      const end = CHAPTERS[i + 1]?.at ?? RETURN
      progress.set((now - start) / (end - start))
      setActive(i)
    },
    [progress],
  )

  return (
    <Section id="film">
      {/* On phones the film sits between the headline and the chapters, so it stays in view while they are tapped. */}
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-8 lg:grid-cols-12">
        <Heading title="Plan once. Fund one step at a time." className="lg:col-span-6 lg:self-end">
          Watch the 19-second flow or click any step to jump straight there.
        </Heading>
        <Reveal i={1} className="lg:col-span-6 lg:col-start-7 lg:row-span-2 lg:row-start-1">
          <CalculatorVideo ref={film} payoutAt={CHAPTERS[3].at} onTime={onTime} />
        </Reveal>
        <Reveal i={1} className="lg:col-span-6 lg:self-start">
          <ol className="border-t border-white/[0.07]">
            {CHAPTERS.map((c, i) => (
              <li key={c.title} className="relative border-b border-white/[0.07]">
                <button
                  type="button"
                  // The middle of the frame, so rounding can never land on the one before it.
                  onClick={() => film.current?.seekTo(c.at + 0.5 / FPS)}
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
          <a href="#planner" onClick={scrollOnClick('planner')} className={cn(BUTTON, 'mt-4 -ml-3 px-3 text-zinc-200 hover:text-white')}>
            Jump to interactive planner
            <ArrowDown className="size-4 transition-[translate] duration-200 group-hover:translate-y-0.5" aria-hidden />
          </a>
        </Reveal>
      </div>
    </Section>
  )
}
