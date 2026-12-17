import { AnimatePresence, motion } from 'framer-motion'
import { RefreshCw, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { roleLabel } from '@/lib/api'
import { useSession } from '@/lib/session-context'

/** Cross-tab guard: another tab changed who is signed in, so this tab stops writing until reload. */
export function SessionChangedBanner() {
  const { change } = useSession()
  const text =
    change?.kind === 'switched'
      ? `You signed in as ${change.name}${change.role ? ` (${roleLabel(change.role)})` : ''} in another tab.`
      : change?.kind === 'signed-out'
        ? 'You signed out in another tab.'
        : change
          ? 'Your session changed in another tab.'
          : ''

  return (
    <AnimatePresence>
      {change && (
        <motion.div
          initial={{ y: -48, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -48, opacity: 0 }}
          className="no-print fixed inset-x-0 top-0 z-[60] flex justify-center p-2"
          role="alert"
        >
          <div className="flex max-w-2xl flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-950 shadow-lg">
            <TriangleAlert className="size-4 shrink-0 text-amber-600" aria-hidden />
            <span>
              <strong>{text}</strong> This tab is paused so nothing is done as the wrong person.
            </span>
            <Button size="sm" onClick={() => window.location.reload()} className="ml-auto">
              <RefreshCw /> Reload
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
