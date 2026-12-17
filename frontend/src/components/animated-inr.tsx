import { useEffect, useRef, useState } from 'react'
import { animate, useReducedMotion } from 'framer-motion'
import { formatInr, formatInrShort } from '@/lib/api'

/** Counts a rupee figure from its last value to the next. Always integer paise underneath. */
export function AnimatedInr({ paise, short = false, className }: { paise: number; short?: boolean; className?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(paise)
  const from = useRef(paise)

  useEffect(() => {
    if (reduce) {
      setShown(paise)
      from.current = paise
      return
    }
    const controls = animate(from.current, paise, {
      duration: 0.7,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    })
    from.current = paise
    return () => controls.stop()
  }, [paise, reduce])

  const fmt = short ? formatInrShort : formatInr
  return <span className={className}>{fmt(short ? Math.round(shown / 100) * 100 : shown)}</span>
}
