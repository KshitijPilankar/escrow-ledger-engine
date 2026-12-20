import { useEffect, useState, type RefObject } from 'react'

/** True while `host` is on screen and the tab is visible: the only time a loop or timer should run. */
export function useOnStage(host: RefObject<HTMLElement | null>): boolean {
  const [onStage, setOnStage] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
    let onScreen = false
    const sync = () => setOnStage(onScreen && !document.hidden)
    const view = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting
        sync()
      },
      { threshold: 0.25 },
    )
    view.observe(el)
    document.addEventListener('visibilitychange', sync)
    return () => {
      view.disconnect()
      document.removeEventListener('visibilitychange', sync)
    }
  }, [host])

  return onStage
}
