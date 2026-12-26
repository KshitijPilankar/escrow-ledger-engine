import { useEffect, useState, type RefObject } from 'react'
import { useMotionValue } from 'framer-motion'

/**
 * A video's position as a motion value, sampled every frame while it plays, so progress lines move smoothly
 * without re-rendering React. Spread `events` on the `<video>`.
 */
export function useFilmClock(video: RefObject<HTMLVideoElement | null>) {
  const time = useMotionValue(0)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    let frame = requestAnimationFrame(function tick() {
      if (video.current) time.set(video.current.currentTime)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, time, video])

  const sync = () => {
    const v = video.current
    if (!v) return
    time.set(v.currentTime)
    // Autoplay can start before the element is on the page, and that `play` event is never heard.
    setPlaying(!v.paused)
  }
  const events = { onPlay: sync, onPause: sync, onSeeked: sync, onTimeUpdate: sync }

  return { time, playing, events }
}
