import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { Check, Loader2 } from 'lucide-react'
import { cn } from 'cn'

export const HOLD_MS = 1200

type Phase = 'idle' | 'holding' | 'armed' | 'running' | 'done'

const TONES = {
  success: 'bg-[#047857] text-white hover:bg-[#065f46]',
  warning: 'bg-amber-500 text-amber-950 hover:bg-amber-400',
  primary: 'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500 dark:hover:bg-indigo-600',
}

/**
 * For actions that cannot be undone: hold with a pointer, Enter or Space for 1.2 s while the button fills.
 * Letting go early resets it. Screen readers, which can only "click", get a two-step confirmation instead.
 * `onConfirm` returns false when the action failed, and the button is ready to be held again.
 */
export function HoldToConfirmButton({
  children,
  onConfirm,
  tone = 'primary',
  disabled = false,
  className,
}: {
  children: ReactNode
  onConfirm: () => boolean | void | Promise<boolean | void>
  tone?: keyof typeof TONES
  disabled?: boolean
  className?: string
}) {
  const [phase, setPhase] = useState<Phase>('idle')
  const timer = useRef<number | undefined>(undefined)
  const alive = useRef(true)
  const reduce = useReducedMotion()
  const hintId = useId()
  const locked = disabled || phase === 'running' || phase === 'done'

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  async function fire() {
    setPhase('running')
    let ok = false
    try {
      ok = (await onConfirm()) !== false
    } finally {
      if (alive.current) setPhase(ok ? 'done' : 'idle')
    }
  }

  function start() {
    if (locked) return
    window.clearTimeout(timer.current)
    setPhase('holding')
    timer.current = window.setTimeout(() => void fire(), HOLD_MS)
  }

  function cancel() {
    window.clearTimeout(timer.current)
    setPhase((p) => (p === 'holding' || p === 'armed' ? 'idle' : p))
  }

  const holdKey = (key: string) => key === 'Enter' || key === ' '
  const filled = phase === 'holding' || phase === 'running' || phase === 'done'

  return (
    <button
      type="button"
      data-hold-button
      data-phase={phase}
      aria-describedby={hintId}
      aria-disabled={locked || undefined}
      onPointerDown={(e) => e.button === 0 && start()}
      onPointerUp={() => phase === 'holding' && cancel()}
      onPointerLeave={() => phase === 'holding' && cancel()}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if (!holdKey(e.key)) return
        e.preventDefault()
        if (!e.repeat) start()
      }}
      onKeyUp={(e) => {
        if (!holdKey(e.key)) return
        e.preventDefault()
        if (phase === 'holding') cancel()
      }}
      onBlur={cancel}
      onContextMenu={(e) => e.preventDefault()}
      // A click with no pointer and no key behind it comes from assistive technology.
      onClick={(e) => {
        if (e.detail !== 0 || locked) return
        if (phase === 'armed') void fire()
        else setPhase('armed')
      }}
      className={cn(
        'relative isolate inline-flex h-11 min-w-44 touch-none items-center justify-center overflow-hidden rounded-lg px-4 text-sm font-medium whitespace-nowrap select-none',
        'transition-[scale,opacity,background-color] duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/60 active:scale-[0.97] motion-reduce:active:scale-100',
        TONES[tone],
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <span
        aria-hidden
        data-hold-fill
        className="absolute inset-0 -z-10 origin-left bg-black/25"
        style={{
          transform: `scaleX(${filled ? 1 : 0})`,
          // Reduced motion: no sweep, the whole button just darkens while held.
          transition: reduce ? 'none' : phase === 'holding' ? `transform ${HOLD_MS}ms linear` : 'transform 150ms ease-out',
        }}
      />
      {/* Every label sits in one cell, so the button never changes width. */}
      <span className="grid place-items-center [&>span]:col-start-1 [&>span]:row-start-1 [&>span]:flex [&>span]:items-center [&>span]:gap-1.5">
        <span className={cn((phase === 'running' || phase === 'done' || phase === 'armed') && 'invisible')}>{children}</span>
        {phase === 'armed' && <span>Activate again to confirm</span>}
        {phase === 'running' && (
          <span>
            <Loader2 className="size-4 animate-spin" aria-hidden /> Working…
          </span>
        )}
        {phase === 'done' && (
          <span>
            <Check className="size-4" aria-hidden /> Confirmed
          </span>
        )}
      </span>
      <span id={hintId} className="sr-only">
        Press and hold to confirm.
      </span>
    </button>
  )
}
