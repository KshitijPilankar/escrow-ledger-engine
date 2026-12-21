import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { cn } from 'cn'
import { Card, Count, PRIMARY, QUIET, Status } from './kit'

const COLS = 10
const CLICKS = 50
/** The whole burst, in ms. */
const BURST = 900
const FLASH = 240
/** When the first late click is answered. The winner has the board to itself until then. */
const FIRST_REFUSAL = 130

/** The refusals run outwards from the first cell. */
const FAR = Math.hypot(COLS - 1, CLICKS / COLS - 1)
const DELAYS = Array.from({ length: CLICKS }, (_, i) => (i === 0 ? 0 : FIRST_REFUSAL + (Math.hypot(i % COLS, Math.floor(i / COLS)) / FAR) * (BURST - FLASH - FIRST_REFUSAL)))

const DORMANT = 'rgba(255, 255, 255, 0.06)'
const PAID = '#10B981'
const REFUSED = 'rgba(161, 161, 170, 0.3)'
const AMBER = 'rgba(245, 158, 11, 0.75)'

const STEPS = [
  { title: 'First click locks the milestone', body: 'From that moment nothing else can touch its money.' },
  { title: 'The other 49 queue behind it', body: 'Double clicks, second tabs and slow connections all wait in line.' },
  { title: 'Every late click gets the same safe answer', body: 'It is told the milestone is already paid, and ₹0 moves.' },
]

type Phase = 'ready' | 'firing' | 'settled'

/** Fifty approvals for one milestone. Cell 1 gets there first, and the answers reach the rest in one wave. */
export function Race() {
  const reduce = useReducedMotion()
  const cells = useRef<HTMLDivElement>(null)
  const refused = useRef<HTMLSpanElement>(null)
  const [phase, setPhase] = useState<Phase>('ready')
  const [run, setRun] = useState(0)
  const fired = phase !== 'ready'

  // Before paint: the cells already carry their final colours, and the animation holds them back until their turn.
  useLayoutEffect(() => {
    if (run === 0 || reduce || !cells.current) return
    const waves = Array.from(cells.current.children, (cell, i) =>
      cell.animate(i === 0 ? { backgroundColor: [DORMANT, '#6EE7B7', PAID] } : { backgroundColor: [DORMANT, AMBER, REFUSED] }, { duration: FLASH, delay: DELAYS[i], fill: 'backwards', easing: 'ease-out' }),
    )
    return () => waves.forEach((w) => w.cancel())
  }, [run, reduce])

  // The count of refusals follows the same schedule as the cells. It writes to the node, so the burst never renders React.
  useEffect(() => {
    if (phase !== 'firing') return
    let id = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = now - start
      if (t >= BURST) return setPhase('settled')
      if (refused.current) refused.current.textContent = `${DELAYS.filter((d, i) => i > 0 && d + FLASH / 2 <= t).length}`
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [phase, run])

  function fire() {
    setRun((n) => n + 1)
    setPhase(reduce ? 'settled' : 'firing')
  }

  return (
    <div className="grid w-full grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-8 lg:grid-cols-12 lg:grid-rows-[1fr_auto] lg:gap-y-6">
      <div className="flex flex-col lg:col-span-5">
        <ol className="border-t border-white/[0.07]">
          {STEPS.map((s, i) => (
            <li key={s.title} className="grid grid-cols-[1.75rem_minmax(0,1fr)] border-b border-white/[0.07] py-4">
              <span className="text-[15px] leading-6 text-zinc-400 tabular-nums">{i + 1}</span>
              <div>
                <p className="text-[15px] leading-6 font-medium text-white">{s.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-pretty text-zinc-400">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <button type="button" onClick={fire} className={PRIMARY}>
            Fire 50 concurrent clicks
          </button>
          <button type="button" onClick={() => setPhase('ready')} disabled={!fired} className={QUIET}>
            Reset
          </button>
        </div>
      </div>

      <Card className="flex flex-col lg:col-span-7" data-race={phase}>
        <div className="relative flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-[15px] font-medium text-white tabular-nums">Milestone · ₹15,000</p>
          <Status tone={fired ? 'emerald' : 'zinc'}>{fired ? 'Paid once' : 'Waiting for approval'}</Status>
        </div>

        <div ref={cells} aria-hidden className="relative mt-5 grid min-h-44 flex-1 auto-rows-fr grid-cols-10 gap-1.5">
          {DELAYS.map((_, i) => (
            <span key={i} data-cell className="rounded-[4px]" style={{ backgroundColor: !fired ? DORMANT : i === 0 ? PAID : REFUSED }} />
          ))}
        </div>
        {/* Always in place, so the answers never push the counters down. */}
        <div className={cn('relative mt-4 flex flex-wrap justify-between gap-x-6 gap-y-1 transition-opacity duration-200', fired ? 'opacity-100' : 'opacity-0')} aria-hidden={!fired}>
          <Status tone="emerald">1st · Paid ₹15,000</Status>
          <Status tone="zinc" className={cn('transition-opacity duration-200', phase === 'settled' ? 'opacity-100' : 'opacity-0')}>
            49 · Already paid · ₹0 moved
          </Status>
        </div>

        <dl className="relative mt-5 grid grid-cols-3 gap-4 border-t border-white/[0.07] pt-4">
          <Count label="Paid">{fired ? 1 : 0}</Count>
          <Count label="Blocked">
            {/* A fresh node per phase, because the burst writes into this one behind React's back. */}
            <span key={phase} ref={refused}>
              {phase === 'settled' ? CLICKS - 1 : 0}
            </span>
          </Count>
          <Count label="Moved">{fired ? '₹15,000' : '₹0'}</Count>
        </dl>
        <p role="status" className="sr-only">
          {phase === 'settled' && '1 click paid ₹15,000. 49 clicks were told the milestone is already paid, and moved nothing.'}
        </p>
      </Card>

      <p className="text-xs leading-relaxed text-pretty text-zinc-400 lg:col-span-12">
        A simulation in your browser. The same race runs against the real engine in our tests: 50 approvals at once, 1 paid, 49 refused.
      </p>
    </div>
  )
}
