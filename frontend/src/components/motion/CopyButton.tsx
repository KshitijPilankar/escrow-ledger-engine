import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'

const swap = {
  initial: { opacity: 0, scale: 0.6, filter: 'blur(3px)' },
  animate: { opacity: 1, scale: 1, filter: 'blur(0px)' },
  exit: { opacity: 0, scale: 0.6, filter: 'blur(3px)' },
}

/** Copies `value`; the icon crossfades to a green check and "Copied!" for two seconds. 28 px to look at, 44 px to hit. */
export function CopyButton({ value, label, className, side = 'top' }: { value: string; label: string; className?: string; side?: 'top' | 'right' }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  function copy() {
    const fail = () => toast.error('Your browser blocked copying. Select the text and copy it by hand.', { duration: 6000 })
    if (!navigator.clipboard) return void fail()
    navigator.clipboard.writeText(value).then(() => setCopied(true), fail)
  }

  return (
    <button
      type="button"
      data-copy
      onClick={copy}
      aria-label={label}
      title={label}
      className={cn(
        'relative inline-grid size-7 shrink-0 place-items-center rounded-md align-middle text-muted-foreground transition-[color,background-color,scale] duration-150 ease-out outline-none',
        'after:absolute after:-inset-2 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] print:hidden',
        className,
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={copied ? 'done' : 'copy'} {...swap} transition={{ duration: 0.15, ease: 'easeOut' }} className="grid place-items-center">
          {copied ? <Check className="size-3.5 text-emerald-700 dark:text-emerald-300" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
        </motion.span>
      </AnimatePresence>
      {/* Floats outside the button, so nothing beside it moves. */}
      <span role="status" className={cn('pointer-events-none absolute', side === 'top' ? 'bottom-full left-1/2 mb-1 -translate-x-1/2' : 'top-1/2 left-full ml-1 -translate-y-1/2')}>
        <AnimatePresence>
          {copied && (
            <motion.span
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="block rounded-md border bg-popover px-1.5 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap text-emerald-700 shadow-sm dark:text-emerald-300"
            >
              Copied!
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </button>
  )
}
