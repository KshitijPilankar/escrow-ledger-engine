import { motion } from 'framer-motion'

/** Animated check inside a drawing ring, for a confirmed release. */
export function SuccessRing({ size = 88 }: { size?: number }) {
  return (
    <motion.svg width={size} height={size} viewBox="0 0 88 88" fill="none" initial="hidden" animate="visible" aria-hidden>
      <motion.circle
        cx="44"
        cy="44"
        r="40"
        className="fill-emerald-50"
        variants={{ hidden: { scale: 0.6, opacity: 0 }, visible: { scale: 1, opacity: 1, transition: { duration: 0.35 } } }}
        style={{ originX: '50%', originY: '50%' }}
      />
      <motion.circle
        cx="44"
        cy="44"
        r="38"
        stroke="var(--success)"
        strokeWidth="4"
        strokeLinecap="round"
        transform="rotate(-90 44 44)"
        variants={{ hidden: { pathLength: 0 }, visible: { pathLength: 1, transition: { duration: 0.6, ease: 'easeInOut' } } }}
      />
      <motion.path
        d="M28 45.5 39 56l21-23"
        stroke="var(--success)"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        variants={{ hidden: { pathLength: 0, opacity: 0 }, visible: { pathLength: 1, opacity: 1, transition: { delay: 0.45, duration: 0.4, ease: 'easeOut' } } }}
      />
    </motion.svg>
  )
}
