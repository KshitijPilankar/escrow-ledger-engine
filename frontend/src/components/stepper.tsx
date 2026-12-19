import { Check, CircleSlash, Scale, Undo2 } from 'lucide-react'
import { motion } from 'framer-motion'
import { cn } from 'cn'
import type { MilestoneStatus } from '@/lib/api'
import { milestoneSteps } from '@/lib/domain'

const BRANCH_ICON = { DISPUTED: Scale, REFUNDED: Undo2, CANCELLED: CircleSlash } as const

export function MilestoneStepper({ status, className }: { status: MilestoneStatus; className?: string }) {
  const steps = milestoneSteps(status)
  return (
    <ol className={cn('flex items-center', className)} aria-label="Milestone progress">
      {steps.map((step, i) => {
        const last = i === steps.length - 1
        const Icon = step.state === 'branch' ? BRANCH_ICON[step.key as keyof typeof BRANCH_ICON] : null
        const dot =
          step.state === 'done'
            ? step.tone === 'success'
              ? 'bg-emerald-600 text-white ring-emerald-600'
              : 'bg-primary text-primary-foreground ring-primary'
            : step.state === 'current'
              ? 'bg-card text-accent-foreground ring-2 ring-primary'
              : step.state === 'branch'
                ? step.tone === 'warning'
                  ? 'bg-amber-400 text-amber-950 ring-amber-400'
                  : step.tone === 'danger'
                    ? 'bg-rose-500 text-white ring-rose-500'
                    : 'bg-slate-300 text-slate-700 ring-slate-300'
                : 'bg-card text-muted-foreground ring-1 ring-border'
        const nextDone = steps[i + 1] && steps[i + 1].state !== 'upcoming'
        return (
          <li key={step.key} className={cn('flex items-center', !last && 'flex-1')} aria-current={step.state === 'current' ? 'step' : undefined}>
            <div className="flex flex-col items-center gap-1">
              <span className={cn('relative grid size-6 place-items-center rounded-full text-xs font-semibold ring-1', dot)}>
                {step.state === 'done' ? (
                  <Check className="size-3.5" strokeWidth={3} aria-hidden />
                ) : Icon ? (
                  <Icon className="size-3.5" aria-hidden />
                ) : (
                  i + 1
                )}
                {step.state === 'current' && (
                  <motion.span
                    className="absolute inset-0 rounded-full ring-2 ring-primary/40"
                    animate={{ scale: [1, 1.5], opacity: [0.6, 0] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                    aria-hidden
                  />
                )}
              </span>
              <span
                className={cn(
                  'text-xs font-medium whitespace-nowrap',
                  step.state === 'upcoming' ? 'text-muted-foreground' : 'text-foreground',
                  step.state === 'branch' && step.tone === 'warning' && 'text-amber-700',
                  step.state === 'branch' && step.tone === 'danger' && 'text-rose-700',
                )}
              >
                {step.label}
              </span>
            </div>
            {!last && (
              <span className="mx-1.5 mb-5 h-0.5 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
                <motion.span
                  className={cn('block h-full', steps[i + 1]?.state === 'branch' ? 'bg-slate-300' : step.state === 'done' && step.tone === 'success' ? 'bg-emerald-600' : 'bg-primary')}
                  initial={false}
                  animate={{ width: nextDone ? '100%' : '0%' }}
                  transition={{ duration: 0.5, ease: 'easeOut' }}
                />
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
