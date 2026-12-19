import { AnimatePresence, motion } from 'framer-motion'
import { formatInr } from '@/lib/api'
import { EASE_OUT } from './site-config'

export interface MoneyRow {
  action: 'Locked' | 'Released' | 'Refunded'
  milestone: string
  from: string
  to: string
  paise: number
}

/** A sample money trail for the dark bands. Columns on wide screens, two stacked lines on phones, nothing truncated. */
export function MoneyRows({ rows }: { rows: readonly MoneyRow[] }) {
  return (
    <div>
      <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_6.5rem] gap-4 pb-2 text-xs text-mist-3 sm:grid">
        <span>What happened</span>
        <span>From and to</span>
        <span className="text-right">Amount</span>
      </div>
      <ul>
        <AnimatePresence initial={false}>
          {rows.map((r, i) => (
            <motion.li
              key={i}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="overflow-hidden border-t border-white/8 max-sm:first:border-t-0"
            >
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.3fr)_6.5rem]">
                <div className="min-w-0">
                  <p className="text-sm text-mist">{r.action}</p>
                  <p className="text-xs text-mist-3">{r.milestone}</p>
                </div>
                <p className="order-last col-span-2 text-[13px] text-mist-2 sm:order-none sm:col-span-1">
                  {r.from} <span className="text-mist-3" aria-label="to">→</span> {r.to}
                </p>
                <p className="text-right text-sm tabular">{formatInr(r.paise)}</p>
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  )
}
