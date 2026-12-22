/*
 * ActionRail: "Needs your action" as compact event cards (category and timing on top; what happened, the
 * contract and the money below), then an "Upcoming" timeline with date chips. Each card and row is one
 * button. Headings are typography only: the count lives in the page subtitle.
 */
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, Clock } from 'lucide-react'
import { cn } from 'cn'
import type { WorkspaceData } from '@/lib/workspace'
import type { SessionUser } from '@/lib/api'
import { upcomingEvents, type AttentionItem, type UpcomingEvent } from '../attention'
import { categoryFor, cueFor, titleFor, urgencyFor, useOpenContract } from './model'
import { ROW, RULE, SectionTitle, STROKE, SURFACE } from './parts'

const SHOWN = 4
const UPCOMING = 4

function ActionCard({ it }: { it: AttentionItem }) {
  const navigate = useNavigate()
  const category = categoryFor(it)
  return (
    <li>
      <button
        type="button"
        onClick={() => navigate(it.to, { state: { contractId: it.contract.id, milestoneId: it.milestone?.id, at: Date.now() } })}
        className="group block w-full cursor-pointer rounded-xl border border-slate-900/[0.08] bg-white px-3.5 py-3 text-left transition-colors duration-150 ease-out outline-none hover:border-slate-900/[0.18] hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-ring/60 dark:border-white/[0.08] dark:bg-[#101015] dark:hover:border-white/[0.18] dark:hover:bg-[#15151C]"
      >
        <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
          <span className={cn('flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase', category.text)}>
            <span className={cn('size-1.5 rounded-full', category.dot)} aria-hidden />
            {category.label}
          </span>
          <span className="text-slate-500 tabular-nums dark:text-zinc-400">{urgencyFor(it)}</span>
        </span>
        <span className="mt-1.5 flex items-center justify-between gap-3">
          <span className="min-w-0">
            <span className="line-clamp-2 text-[13.5px] leading-snug font-semibold text-pretty">{titleFor(it)}</span>
            <span className="mt-0.5 line-clamp-2 text-xs text-pretty text-slate-500 dark:text-zinc-400" title={it.contract.title}>
              {it.contract.title}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1 text-sm font-medium tabular-nums">
            {cueFor(it)}
            <ArrowRight className="size-3.5 text-muted-foreground transition-[translate,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none" strokeWidth={STROKE} aria-hidden />
          </span>
        </span>
      </button>
    </li>
  )
}

const month = new Intl.DateTimeFormat('en-IN', { month: 'short' })
const fullDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

function DateChip({ at }: { at: Date | null }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-content-center rounded-lg bg-slate-100/80 text-center dark:bg-white/[0.06]">
      {at ? (
        <time dateTime={at.toISOString()} title={fullDate.format(at)}>
          <span className="block text-[10px] leading-3 font-medium tracking-wide text-slate-500 uppercase dark:text-zinc-400">{month.format(at)}</span>
          <span className="block text-[15px] leading-tight font-semibold tabular-nums">{at.getDate()}</span>
        </time>
      ) : (
        <>
          <Clock className="size-4 text-slate-500 dark:text-zinc-400" strokeWidth={STROKE} aria-hidden />
          <span className="sr-only">No date yet</span>
        </>
      )}
    </span>
  )
}

function Upcoming({ events }: { events: UpcomingEvent[] }) {
  const open = useOpenContract()
  return (
    <section className={cn(SURFACE, 'overflow-hidden')} aria-labelledby="overview-upcoming">
      <h2 id="overview-upcoming" className="px-4 pt-3.5 pb-2 text-[15px] font-medium">
        Upcoming
      </h2>
      <ul className="pb-1.5">
        {events.map((e) => (
          <li key={e.key} className={cn('border-t first:border-t-0', RULE)}>
            <button type="button" onClick={() => open(e.contractId, e.milestoneId)} className={cn(ROW, 'flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left')}>
              <DateChip at={e.at} />
              <span className="min-w-0">
                <span className="line-clamp-2 text-[13.5px] leading-snug font-medium text-pretty">{e.title}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500 tabular-nums dark:text-zinc-400">{e.detail}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function ActionRail({ user, data, items, className }: { user: SessionUser; data: WorkspaceData; items: AttentionItem[]; className?: string }) {
  const navigate = useNavigate()
  const upcoming = upcomingEvents(user, data.contracts).slice(0, UPCOMING)
  const elsewhere = user.role === 'ARBITRATOR' ? '/disputes' : '/contracts'

  return (
    <aside className={cn('space-y-6', className)} aria-label="Your queue">
      <section aria-labelledby="overview-needs">
        <SectionTitle id="overview-needs" title="Needs your action" className="pb-3">
          {items.length > SHOWN && (
            <button type="button" onClick={() => navigate(elsewhere)} aria-label={`View all ${items.length} items`} className="cursor-pointer rounded text-xs text-muted-foreground transition-colors duration-150 ease-out outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50">
              View all ›
            </button>
          )}
        </SectionTitle>
        {items.length === 0 ? (
          <div className={cn(SURFACE, 'flex items-start gap-2.5 px-4 py-3.5 text-sm')} role="status">
            <Check className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2} aria-hidden />
            <span>
              <span className="block font-medium">You’re all caught up</span>
              <span className="text-muted-foreground">No pending approvals or open disputes.</span>
            </span>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {items.slice(0, SHOWN).map((it) => (
              <ActionCard key={it.key} it={it} />
            ))}
          </ul>
        )}
      </section>

      {upcoming.length > 0 && <Upcoming events={upcoming} />}
    </aside>
  )
}
