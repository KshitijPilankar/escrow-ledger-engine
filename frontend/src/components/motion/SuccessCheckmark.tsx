import { motion, useReducedMotion } from 'motion/react'

/** A circle draws (400 ms), then, 50 ms later, the tick (250 ms). */
export function SuccessCheckmark({ size = 64 }: { size?: number }) {
  const reduce = useReducedMotion()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke="var(--success)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <motion.circle
        cx="32"
        cy="32"
        r="28"
        transform="rotate(-90 32 32)"
        initial={reduce ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { duration: 0.4, ease: 'easeOut' }, opacity: { duration: 0.05 } }}
      />
      <motion.path
        d="M20 33.5 28.5 41.5 44 24.5"
        initial={reduce ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ pathLength: { delay: 0.45, duration: 0.25, ease: 'easeOut' }, opacity: { delay: 0.45, duration: 0.01 } }}
      />
    </svg>
  )
}
