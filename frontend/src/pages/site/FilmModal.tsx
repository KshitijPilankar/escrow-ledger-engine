import { useRef, useState } from 'react'
import { useMotionValueEvent } from 'framer-motion'
import { Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { FILM_POSTER, FILM_SECONDS, FILM_SRC } from './site-config'
import { useFilmClock } from './use-film-clock'

const BUTTON = 'grid size-10 shrink-0 place-items-center rounded-full bg-white/10 text-white outline-none transition-colors hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-ring/70'

const clock = (s: number) => `0:${String(Math.floor(s)).padStart(2, '0')}`

/** The film with its sound, started by the click that opened the dialog. */
function Cinema() {
  const video = useRef<HTMLVideoElement>(null)
  const scrub = useRef<HTMLInputElement>(null)
  const { time, playing, events } = useFilmClock(video)
  const [muted, setMuted] = useState(false)
  const [second, setSecond] = useState(0)

  const paint = (t: number) => {
    const input = scrub.current
    if (!input) return
    input.value = String(t)
    input.style.setProperty('--played', `${Math.min(100, (t / FILM_SECONDS) * 100)}%`)
  }

  useMotionValueEvent(time, 'change', (t) => {
    paint(t)
    setSecond(Math.floor(t))
  })

  const toggle = () => {
    const v = video.current
    if (!v) return
    if (v.paused) void v.play().catch(() => {})
    else v.pause()
  }

  const seek = (t: number) => {
    if (video.current) video.current.currentTime = t
    time.set(t)
  }

  return (
    <div className="w-full max-w-[min(72rem,calc((100dvh-11rem)*16/9))]">
      {/* If the browser refuses to start with sound, it stays paused: pressing play then gives sound. */}
      <video ref={video} className="aspect-video w-full rounded-2xl border border-white/10 bg-black" src={FILM_SRC} poster={FILM_POSTER} autoPlay muted={muted} playsInline onClick={toggle} {...events} />
      <div className="mt-4 flex items-center gap-3">
        <button type="button" onClick={toggle} className={BUTTON} aria-label={playing ? 'Pause' : 'Play'}>
          {playing ? <Pause className="size-4 fill-current" aria-hidden /> : <Play className="size-4 fill-current" aria-hidden />}
        </button>
        <button type="button" onClick={() => setMuted((m) => !m)} className={BUTTON} aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX className="size-4" aria-hidden /> : <Volume2 className="size-4" aria-hidden />}
        </button>
        <input
          ref={scrub}
          type="range"
          min={0}
          max={FILM_SECONDS}
          step={0.01}
          defaultValue={0}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Seek"
          aria-valuetext={`${clock(second)} of ${clock(FILM_SECONDS)}`}
          className="h-6 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent outline-none focus-visible:[&::-webkit-slider-thumb]:ring-3 focus-visible:[&::-webkit-slider-thumb]:ring-ring [&::-moz-range-progress]:h-1 [&::-moz-range-progress]:bg-white [&::-moz-range-thumb]:size-3 [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-track]:h-1 [&::-moz-range-track]:bg-white/20 [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-[linear-gradient(to_right,white_var(--played,0%),rgba(255,255,255,0.2)_var(--played,0%))] [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
        />
        <span className="shrink-0 text-xs text-mist-2 tabular">
          {clock(second)} / {clock(FILM_SECONDS)}
        </span>
      </div>
    </div>
  )
}

export default function FilmModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        // The content fills the screen, so a click beside the film is what "outside" means here.
        onClick={(e) => e.target === e.currentTarget && onOpenChange(false)}
        className="top-0 left-0 h-dvh max-h-none w-screen max-w-none translate-x-0 translate-y-0 items-center justify-center gap-0 rounded-none bg-[rgba(6,6,9,0.95)] p-4 text-mist ring-0 sm:max-w-none sm:p-8"
      >
        <DialogTitle className="sr-only">Milestone Escrow product film</DialogTitle>
        <DialogDescription className="sr-only">A 34-second film about locking a milestone in escrow and releasing it on approval.</DialogDescription>
        <DialogClose className={`${BUTTON} absolute top-4 right-4`} aria-label="Close film">
          <X className="size-5" aria-hidden />
        </DialogClose>
        <Cinema />
      </DialogContent>
    </Dialog>
  )
}
