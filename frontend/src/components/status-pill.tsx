import { cn } from 'cn'
import { statusLabel } from '@/lib/api'
import { STATUS_TONE, TONE_CLASS, type Tone } from '@/lib/domain'

export function StatusPill({ status, tone, className, children }: { status?: string; tone?: Tone; className?: string; children?: React.ReactNode }) {
  const t = tone ?? STATUS_TONE[status ?? ''] ?? 'neutral'
  return (
    <span
      className={cn(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset',
        TONE_CLASS[t],
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {children ?? statusLabel(status)}
    </span>
  )
}
