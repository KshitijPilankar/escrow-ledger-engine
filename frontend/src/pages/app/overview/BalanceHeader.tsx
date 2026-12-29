/*
 * BalanceHeader: the three core figures on one hairline strip. No icon boxes, no ".00" on whole rupees.
 * The first figure is the headline and sits one size up. Figures are Newsreader (see <Rupees>); labels stay Inter.
 */
import { cn } from 'cn'
import { OdometerAmount } from '@/components/motion/OdometerAmount'
import { type SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import { figuresFor } from './model'
import { DIVIDE, SURFACE } from './parts'

export function BalanceHeader({ user, data, className }: { user: SessionUser; data: WorkspaceData; className?: string }) {
  const figures = figuresFor(user, data)
  return (
    <section data-tour="balances" aria-label="Balances" className={cn(SURFACE, className)}>
      <dl className={cn('grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0', DIVIDE)}>
        {figures.map((f, i) => (
          <div key={f.label} className="min-w-0 px-5 py-4 sm:py-5">
            <dt className="text-sm text-muted-foreground">{f.label}</dt>
            <dd className={cn('mt-1.5 leading-none', i === 0 ? 'text-[30px] sm:text-[34px]' : 'text-[30px]')}>
              <OdometerAmount paise={f.paise} short serif className="font-medium" />
            </dd>
            <dd className="mt-1 text-xs text-muted-foreground tabular">{f.note}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
