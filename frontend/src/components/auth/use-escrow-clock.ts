import { useEffect, type RefObject } from 'react'
import { animate, useMotionValue, type AnimationPlaybackControls } from 'framer-motion'

/** One loop, in seconds. At 0 nothing is lit, so 0 is also the reduced-motion still. */
const LOOP = 7.6

/**
 * The single clock behind the whole story, in seconds from 0 to 7.6. It is paused while `host` is off screen or
 * the tab is hidden, and rests at 0 when motion is reduced.
 */
export function useEscrowClock(host: RefObject<HTMLElement | null>) {
  const clock = useMotionValue(0)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let controls: AnimationPlaybackControls | null = null
    let onScreen = false

    const sync = () => {
      if (reduce.matches) {
        controls?.stop()
        controls = null
        clock.set(0)
      } else if (onScreen && !document.hidden) {
        if (controls) controls.play()
        else controls = animate(clock, [0, LOOP], { duration: LOOP, ease: 'linear', repeat: Infinity })
      } else {
        controls?.pause()
      }
    }
    const view = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
      sync()
    })

    view.observe(el)
    document.addEventListener('visibilitychange', sync)
    reduce.addEventListener('change', sync)
    return () => {
      controls?.stop()
      view.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduce.removeEventListener('change', sync)
    }
  }, [host, clock])

  return clock
}
