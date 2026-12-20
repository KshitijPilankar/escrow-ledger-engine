import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { cn } from 'cn'
import { useOnStage } from '@/lib/use-on-stage'
import { BEAM, FOCUS } from './kit'

/** Files in `frontend/public/media`, served under the app's base path (/app/media/...) in dev and in the build. */
const MEDIA = `${import.meta.env.BASE_URL}media/`

/** When the film shows "Settled" (seconds): the ring turns green from here to the end. */
const SETTLED = 19

export interface ExplainerHandle {
  /** Jump to `seconds` and make sure the film is running. */
  seekTo: (seconds: number) => void
}

/** The 22-second film of one milestone. It runs only while it is on screen, and waits for Play under reduced motion. */
export function EscrowExplainerVideo({ ref, onTimeUpdate, className }: { ref?: Ref<ExplainerHandle>; onTimeUpdate?: (currentTime: number) => void; className?: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const ring = useRef<SVGCircleElement>(null)
  const onStage = useOnStage(frame)
  const reduce = useReducedMotion()
  // What the visitor wants. Scrolling away pauses the film without changing this.
  const [playing, setPlaying] = useState(!reduce)

  const start = () => {
    setPlaying(true)
    video.current?.play().catch((e: DOMException) => {
      // The browser refused to play (battery saver, autoplay policy): offer Play instead of a stuck Pause.
      if (e.name === 'NotAllowedError') setPlaying(false)
    })
  }

  /** Draws the ring and tells the chapters where the film is. Straight to the DOM, so no frame renders React. */
  const sync = useCallback(() => {
    const film = video.current
    if (!film) return
    if (ring.current && film.duration) {
      ring.current.style.strokeDashoffset = String(1 - film.currentTime / film.duration)
      ring.current.style.stroke = film.currentTime >= SETTLED ? BEAM.emerald : BEAM.indigo
    }
    onTimeUpdate?.(film.currentTime)
  }, [onTimeUpdate])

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

  useImperativeHandle(ref, () => ({
    seekTo(seconds) {
      if (!video.current) return
      video.current.currentTime = seconds
      sync()
      start()
    },
  }))

  return (
    <div ref={frame} className={cn('relative mx-auto aspect-[4/5] w-full max-w-[440px] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#0B0B10]', className)}>
      <video
        ref={video}
        className="size-full object-cover"
        autoPlay={!reduce}
        muted
        loop
        playsInline
        preload="metadata"
        poster={`${MEDIA}poster.webp`}
        aria-label="A ₹45,000 milestone is locked in escrow, delivered, reviewed for up to 72 hours and paid out with no fee. No sound."
      >
        <source src={`${MEDIA}escrow-explainer.webm`} type="video/webm" />
        <source src={`${MEDIA}escrow-explainer.mp4`} type="video/mp4" />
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
  )
}
