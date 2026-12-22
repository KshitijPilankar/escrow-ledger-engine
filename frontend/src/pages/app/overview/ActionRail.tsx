/*
 * ActionRail: "Needs your action" as stacked hairline cards (2 px semantic accent, what happened, the
 * contract, how urgent, and a full-width footer button that names the money), then "Waiting on others".
 * Headings are typography only: the count lives in the page subtitle.
 */
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check } from 'lucide-react'
import { cn } from 'cn'
import type { SessionUser } from '@/lib/api'
import type { WorkspaceData } from '@/lib/workspace'
import type { AttentionItem } from '../attention'
import { accentFor, ctaLabel, titleFor, urgencyFor, useOpenContract, waitingOnOthers } from './model'
import { ROW, RULE, SectionTitle, STROKE, SURFACE } from './parts'

const SHOWN = 6

function ActionCard({ it, user }: { it: AttentionItem; user: SessionUser }) {
  const navigate = useNavigate()
  const accent = accentFor(it)
  return (
    <li className={cn(SURFACE, 'relative overflow-hidden')}>
      <span className={cn('absolute inset-y-0 left-0 w-0.5', accent.bar)} aria-hidden />
      <div className="px-4 pt-3.5 pb-3">
        <p className="text-sm font-medium">{titleFor(it)}</p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{it.contract.title}</p>
        <p className={cn('mt-2.5 text-xs tabular', it.tone === 'warning' ? accent.text : 'text-muted-foreground')}>{urgencyFor(it)}</p>
      </div>
      <button
        type="button"
        onClick={() => navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })}
        className={cn(ROW, 'group flex w-full items-center justify-between gap-2 border-t px-4 py-2.5 text-left text-sm font-medium tabular', RULE)}
      >
        {ctaLabel(it, user.role)}
        <ArrowRight className="size-3.5 text-muted-foreground transition-[translate,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground" strokeWidth={STROKE} aria-hidden />
      </button>
    </li>
  )
}

export function ActionRail({ user, data, items, className }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[]; className?: string }) {
  const navigate = useNavigate()
  const open = useOpenContract()
  const waiting = waitingOnOthers(user, data)
  const shown = items.slice(0, SHOWN)
  const more = items.length - shown.length
  const elsewhere = user.role === 'ARBITRATOR' ? { to: '/disputes', label: 'Disputes' } : { to: '/contracts', label: 'Contracts' }

  return (
    <aside className={cn('space-y-6', className)} aria-label="Your queue">
      <section aria-labelledby="overview-needs">
        <SectionTitle id="overview-needs" title="Needs your action" className="pb-3" />
        {items.length === 0 ? (
          <div className={cn(SURFACE, 'flex items-start gap-2.5 px-4 py-3.5 text-sm')} role="status">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2} aria-hidden />
            <span>
              <span className="block font-medium">You’re all caught up</span>
              <span className="text-muted-foreground">No pending approvals or open disputes.</span>
            </span>
          </div>
        ) : (
          <ul className="space-y-3">
            {shown.map((it) => (
              <ActionCard key={it.key} it={it} user={user} />
            ))}
          </ul>
        )}
        {more > 0 && (
          <button type="button" onClick={() => navigate(elsewhere.to)} className="mt-3 rounded text-xs text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">
            And {more} more in {elsewhere.label}
          </button>
        )}
      </section>

      {waiting.length > 0 && (
        <section aria-labelledby="overview-waiting">
          <SectionTitle id="overview-waiting" title="Waiting on others" className="pb-2" />
          <ul className={cn('border-t', RULE)}>
            {waiting.map((w) => (
              <li key={w.key} className={cn('border-b', RULE)}>
                <button type="button" onClick={() => open(w.contractId)} className={cn(ROW, 'block w-full py-3 text-left')}>
                  <span className="block text-sm">{w.text}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground tabular">{w.meta}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}
