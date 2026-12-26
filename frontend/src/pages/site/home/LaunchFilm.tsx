import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from 'framer-motion'
import { Maximize, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { cn } from 'cn'
import { Reveal } from '../parts'
import { FILM_POSTER, FILM_SECONDS, FILM_SRC } from '../site-config'
import { useFilmClock } from '../use-film-clock'

const CHAPTERS = [
  { at: 0, title: 'End the payment chase', body: 'The client funds the milestone before work begins.' },
  { at: 12.7, title: 'Locked via Razorpay', body: 'Milestone funds sit isolated in escrow until approved.' },
  { at: 15.3, title: 'Instant wallet settlement', body: 'Approved work lands in your wallet—withdraw to UPI or IMPS anytime.' },
  { at: 22.2, title: 'Double-entry proof', body: 'Balanced debits and credits with Net drift: ₹0.' },
] as const

/** Frosted so they read on the film's white frames as well as its dark one. */
const CONTROL =
  'inline-flex h-9 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors outline-none hover:bg-black/80 focus-visible:ring-3 focus-visible:ring-ring/70 sm:h-10'

/** How long a tap keeps the controls up on a touch screen while the film plays. */
const TAP_REVEAL_MS = 2500

const isTouch = () => window.matchMedia('(hover: none)').matches

function ChapterLine({ time, from, to }: { time: MotionValue<number>; from: number; to: number }) {
  const scaleX = useTransform(time, [from, to], [0, 1])
  return <motion.span className="absolute -bottom-px left-0 h-px w-full origin-left bg-mist/70" style={{ scaleX }} aria-hidden />
}

/**
 * The launch film inline, with its chapters beside it. It plays muted while at least half of it is on screen.
 * `suspended` holds it still while the cinema dialog is open. A pause the visitor chose is never undone.
 */
export function LaunchFilm({ suspended }: { suspended: boolean }) {
  const reduce = useReducedMotion()
  const card = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const { time, playing, events } = useFilmClock(video)
  const [muted, setMuted] = useState(true)
  const [inView, setInView] = useState(false)
  // With reduced motion the film waits on its poster until asked.
  const [held, setHeld] = useState(Boolean(reduce))
  const [active, setActive] = useState(0)
  // Touch screens have no hover: a tap brings the controls up for a moment.
  const [tapped, setTapped] = useState(false)
  const tapTimer = useRef(0)
  const shown = !playing || tapped
  const progress = useTransform(time, [0, FILM_SECONDS], [0, 1])

  useMotionValueEvent(time, 'change', (t) => {
    // A hair of slack: a seek can land a few milliseconds short of the chapter it asked for.
    setActive(CHAPTERS.findLastIndex((c) => t >= c.at - 0.05))
  })

  const play = useCallback(() => {
    const v = video.current
    if (!v) return
    v.play().catch((e: DOMException) => {
      // Sound without a fresh gesture can be refused; carry on muted.
      if (e.name !== 'NotAllowedError' || v.muted) return
      v.muted = true
      setMuted(true)
      void v.play().catch(() => {})
    })
  }, [])

  useEffect(() => {
    const el = card.current
    if (!el) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.5), { threshold: [0, 0.5] })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (inView && !held && !suspended) play()
    else video.current?.pause()
  }, [inView, held, suspended, play])

  const reveal = () => {
    if (!isTouch()) return
    setTapped(true)
    window.clearTimeout(tapTimer.current)
    tapTimer.current = window.setTimeout(() => setTapped(false), TAP_REVEAL_MS)
  }

  useEffect(() => () => window.clearTimeout(tapTimer.current), [])

  const toggle = () => {
    if (playing) {
      setHeld(true)
      video.current?.pause()
    } else {
      setHeld(false)
      play()
    }
  }

  // On touch, the first tap on a playing film only shows the controls; it does not pause.
  const tapFilm = () => {
    const touch = isTouch()
    reveal()
    if (!touch || !playing || tapped) toggle()
  }

  const seek = (at: number) => {
    const v = video.current
    if (!v) return
    v.currentTime = at
    time.set(at)
    setHeld(false)
    play()
    card.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' })
  }

  const toggleSound = () => {
    const v = video.current
    if (!v) return
    v.muted = !muted
    setMuted(!muted)
    // Asking for sound is asking to hear the film.
    if (muted && !playing) {
      setHeld(false)
      play()
    }
  }

  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (card.current?.requestFullscreen) void card.current.requestFullscreen()
    // iPhone Safari can only put the video itself full screen.
    else (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.()
  }

  return (
    <section id="film" data-nav-theme="dark" aria-labelledby="film-title" className="relative scroll-mt-20 bg-[#0B0B0F] text-mist">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[minmax(0,1fr)] gap-10 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-x-16 lg:gap-y-10">
        <Reveal className="lg:col-start-1 lg:row-start-1 lg:self-end">
          <h2 id="film-title" className="display text-[2rem] text-mist sm:text-[2.5rem]">
            See Milestone Escrow
            <br />
            <span className="text-mist-3">in 33 seconds.</span>
          </h2>
        </Reveal>

        <Reveal i={1} className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <div
            ref={card}
            className="group relative aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black shadow-[0_40px_90px_-30px_rgba(0,0,0,0.85)] [&:fullscreen]:rounded-none [&:fullscreen]:border-0"
          >
            <video
              ref={video}
              className="size-full object-contain"
              src={FILM_SRC}
              poster={FILM_POSTER}
              muted={muted}
              loop
              playsInline
              preload="metadata"
              disablePictureInPicture
              onClick={tapFilm}
              aria-label="Milestone Escrow launch film"
              {...events}
            />
            <div
              // A press on a control restarts the touch countdown.
              onClick={reveal}
              className={cn(
                'pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between p-2.5 transition-opacity duration-200 ease-in-out sm:p-4',
                // Buttons are out of reach while hidden, so a tap there lands on the film.
                shown
                  ? 'opacity-100 [&_button]:pointer-events-auto'
                  : 'opacity-0 [&_button]:pointer-events-none group-hover:opacity-100 group-hover:[&_button]:pointer-events-auto group-has-focus-visible:opacity-100 group-has-focus-visible:[&_button]:pointer-events-auto',
              )}
            >
              <div className="flex gap-2">
                <button type="button" onClick={toggle} className={cn(CONTROL, 'w-9 sm:w-10')} aria-label={playing ? 'Pause film' : 'Play film'}>
                  {playing ? <Pause className="size-4 fill-current" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}
                </button>
                <button type="button" onClick={toggleSound} className={cn(CONTROL, 'gap-2 px-3.5 text-[13px] font-medium')}>
                  {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
                  {muted ? 'Sound on' : 'Mute'}
                </button>
              </div>
              <button type="button" onClick={fullscreen} className={cn(CONTROL, 'w-9 sm:w-10')} aria-label="Full screen">
                <Maximize className="size-4" aria-hidden />
              </button>
            </div>
            <div
              className={cn(
                'pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-black/15 transition-opacity duration-200',
                shown ? 'opacity-100' : 'opacity-40 group-hover:opacity-100 group-has-focus-visible:opacity-100',
              )}
              aria-hidden
            >
              <motion.div className="h-full origin-left bg-[#5266eb]" style={{ scaleX: progress }} />
            </div>
          </div>
        </Reveal>

        <div className="lg:col-start-1 lg:row-start-2 lg:self-start">
          <ol className="border-t border-white/15">
            {CHAPTERS.map((c, i) => {
              const on = i === active
              return (
                <li key={c.at} className="relative border-b border-white/10">
                  <button type="button" onClick={() => seek(c.at)} aria-current={on ? 'step' : undefined} className="group flex w-full gap-3 py-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/60">
                    <span className={cn('mt-[0.6rem] size-1.5 shrink-0 rounded-full transition-colors', on ? 'bg-mist' : 'bg-transparent')} aria-hidden />
                    <span className="min-w-0">
                      <span className={cn('block text-[17px] transition-colors', on ? 'text-mist' : 'text-mist-3 group-hover:text-mist-2')}>{c.title}</span>
                      <span className={cn('mt-1 block text-sm leading-relaxed transition-colors', on ? 'text-mist-2' : 'text-mist-3')}>{c.body}</span>
                    </span>
                  </button>
                  {on && <ChapterLine time={time} from={c.at} to={CHAPTERS[i + 1]?.at ?? FILM_SECONDS} />}
                </li>
              )
            })}
          </ol>
          <Link to="/demo" className="mt-6 inline-flex min-h-11 items-center text-[17px] text-mist transition-opacity hover:opacity-70">
            <span className="border-b border-mist/60 pb-0.5">Try live demo</span>
          </Link>
        </div>
      </div>
    </section>
  )
}
