import { useCallback, useEffect, useRef, useState } from 'react'
import { motion, useMotionValue, useReducedMotion } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { cn } from 'cn'
import { useOnStage } from '@/lib/use-on-stage'
import { BEAM, FOCUS } from '../how-it-works/kit'

/** Files in `frontend/public/media`, served under the app's base path (/app/media/...) in dev and in the build. */
const MEDIA = `${import.meta.env.BASE_URL}media/`
const FPS = 30

/** `at` is the second each chapter's card enters the film (ENTER in scripts/security-explainer/shots.js). */
const CHAPTERS = [
  { at: 0, label: 'Lock' },
  { at: 4.8, label: 'Balance' },
  { at: 9.6, label: 'Retry' },
  { at: 14.4, label: 'Audit' },
] as const

/** The pill reads "Protected" from here until the first card is back (RESOLVE + 0.1 in shots.js). */
const PROTECTED = 16.7
/** The first card is already back on screen from here to the end, so the loop has no cut. */
const RETURN = 18.4

/**
 * The 19-second security film with its chapter strip. It runs only while it is on screen and the tab is visible,
 * and under reduced motion it shows the poster and waits for Play.
 */
export function SecurityFilm() {
  const frame = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const onStage = useOnStage(frame)
  const reduce = useReducedMotion()
  // What the visitor wants. Scrolling away or hiding the tab pauses the film without changing this.
  const [playing, setPlaying] = useState(!reduce)
  const [active, setActive] = useState(0)
  // A motion value, so the tab's line moves every frame without rendering the strip.
  const progress = useMotionValue(0)

  const start = () => {
    setPlaying(true)
    video.current?.play().catch((e: DOMException) => {
      // The browser refused to play (battery saver, autoplay policy): offer Play instead of a stuck Pause.
      if (e.name === 'NotAllowedError') setPlaying(false)
    })
  }

  /** Draws the ring and moves the chapter line. Straight to the DOM, so no frame renders React. */
  const sync = useCallback(() => {
    const film = video.current
    if (!film) return
    const t = film.currentTime
    if (ring.current && film.duration) {
      ring.current.style.strokeDashoffset = String(1 - t / film.duration)
      ring.current.style.stroke = t >= PROTECTED && t < RETURN ? BEAM.emerald : BEAM.indigo
    }
    // File timestamps are rounded to the millisecond, so a frame can start a hair early.
    const now = t + 0.001 >= RETURN ? 0 : t + 0.001
    const i = CHAPTERS.findLastIndex((c) => c.at <= now)
    const end = CHAPTERS[i + 1]?.at ?? RETURN
    progress.set((now - CHAPTERS[i].at) / (end - CHAPTERS[i].at))
    setActive(i)
  }, [progress])

  useEffect(() => {
    if (playing && onStage) start()
    else video.current?.pause()
  }, [playing, onStage])

  // `timeupdate` fires about four times a second, too coarse to follow the cuts, so read the clock every frame.
  useEffect(() => {
    if (!playing || !onStage) return
    let id = 0
    const tick = () => {
      sync()
      id = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(id)
  }, [sync, playing, onStage])

  const seekTo = (seconds: number) => {
    if (!video.current) return
    video.current.currentTime = seconds
    sync()
    start()
  }

  return (
    <div className="mx-auto w-full max-w-[580px] lg:mr-0">
      <div ref={frame} className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0B0B10]">
        <video
          ref={video}
          className="size-full object-cover"
          autoPlay={!reduce}
          muted
          loop
          playsInline
          preload="metadata"
          poster={`${MEDIA}security-poster.webp`}
          // Seeking while paused (a chapter click under reduced motion) still has to move the ring.
          onSeeked={sync}
          aria-label="Fifty clicks pay a ₹45,000 milestone once, the ledger balances to ₹0 drift, a retried request is recognised and charged nothing extra, and the delivery's fingerprint is sealed. No sound."
        >
          <source src={`${MEDIA}security-explainer.webm`} type="video/webm" />
          <source src={`${MEDIA}security-explainer.mp4`} type="video/mp4" />
        </video>
        <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-white/30 to-transparent" />
        <button
          type="button"
          onClick={() => (playing ? setPlaying(false) : start())}
          aria-label={playing ? 'Pause video' : 'Play video'}
          className={cn(
            // 40px, and the pseudo-element brings its touch target to 44px.
            'absolute bottom-3 left-3 grid h-10 w-10 place-items-center rounded-full bg-[#14141D]/90 text-zinc-200 opacity-90 transition-[color,opacity] duration-150 after:absolute after:-inset-0.5 hover:text-white hover:opacity-100 focus-visible:opacity-100',
            FOCUS,
          )}
        >
          <svg viewBox="0 0 40 40" fill="none" strokeWidth={2} className="pointer-events-none absolute inset-0 size-full -rotate-90" aria-hidden>
            <circle cx={20} cy={20} r={19} stroke="rgba(255,255,255,0.14)" />
            {/* Only the colour eases. The length is set every frame in sync(), so it can never drift from the film. */}
            <circle ref={ring} cx={20} cy={20} r={19} pathLength={1} strokeDasharray="1 1" style={{ stroke: BEAM.indigo, strokeDashoffset: 1 }} className="transition-[stroke] duration-300" />
          </svg>
          {playing ? <Pause className="size-3.5 fill-current" strokeWidth={0} aria-hidden /> : <Play className="size-3.5 translate-x-px fill-current" strokeWidth={0} aria-hidden />}
        </button>
      </div>

      <ol className="mt-3 grid grid-cols-4 gap-1" aria-label="Film chapters">
        {CHAPTERS.map((c, i) => (
          <li key={c.label} className="relative">
            <span aria-hidden className="absolute inset-x-1 top-0 h-0.5 rounded-full bg-white/[0.08]" />
            {active === i && <motion.span aria-hidden style={{ scaleX: progress }} className="absolute inset-x-1 top-0 h-0.5 origin-left rounded-full bg-indigo-400" />}
            <button
              type="button"
              // The middle of the frame, so rounding can never land on the one before it.
              onClick={() => seekTo(c.at + 0.5 / FPS)}
              aria-current={active === i ? 'step' : undefined}
              className={cn('group flex h-11 w-full items-center gap-2 rounded-md px-1 pt-1 text-left text-[13px] leading-5', FOCUS)}
            >
              <span className={cn('tabular-nums transition-colors duration-150', active === i ? 'text-indigo-300' : 'text-zinc-500 group-hover:text-zinc-400')}>0{i + 1}</span>
              <span className={cn('truncate font-medium transition-colors duration-150', active === i ? 'text-white' : 'text-zinc-400 group-hover:text-zinc-200')}>{c.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}
