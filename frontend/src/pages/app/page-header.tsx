import type { ReactNode } from 'react'
import { motion } from 'framer-motion'

/** Module header: muted context line, medium-weight title, actions on the right. */
export function PageHeader({ eyebrow, title, actions, aside }: { eyebrow?: ReactNode; title: ReactNode; actions?: ReactNode; aside?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow && <p className="text-sm text-muted-foreground">{eyebrow}</p>}
        <h1 className="mt-1 text-[1.75rem] leading-tight font-medium tracking-[-0.03em] sm:text-[2rem]">{title}</h1>
      </div>
      {(actions || aside) && (
        <div className="flex flex-wrap items-center gap-2">
          {aside}
          {actions}
        </div>
      )}
    </motion.div>
  )
}
