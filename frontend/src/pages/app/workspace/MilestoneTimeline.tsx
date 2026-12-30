/*
 * MilestoneTimeline: one hairline card, milestones as a connected vertical accordion. Only the milestone
 * that matters most to this role (or the one just linked to) starts open; the rest are one-line rows. A row
 * the user opens or closes keeps that choice; otherwise the open row moves on as the work does.
 */
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown, Download, FileText } from 'lucide-react'
import { cn } from 'cn'
import { DeliveryProof } from '@/components/delivery-proof'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { api, formatInrShort, formatWhenFull, type ContractDetail, type MilestoneResponse, type MilestoneStatus, type SessionUser } from '@/lib/api'
import { milestoneSteps } from '@/lib/domain'
import { autoReleaseText } from '../overview/model'
import { RULE, STROKE, SURFACE } from '../overview/parts'
import { CTA, PRESS } from './press'
import { useActions } from './actions'
import { dueText, hintFor, leadMilestone, milestoneButtons, rowStatus, type MilestoneButton } from './milestone-view'

const ALERT = 'text-amber-700 dark:text-amber-400'

/* ================================================================ buttons */

const RANK: Record<MilestoneButton['rank'], string> = {
  primary: CTA,
  outline: 'h-9 rounded-lg border-slate-900/[0.12] bg-transparent px-3 hover:bg-slate-900/[0.04] dark:border-white/[0.14] dark:bg-transparent dark:hover:bg-white/[0.06]',
  quiet: 'h-9 rounded-lg px-2.5 font-normal text-muted-foreground hover:bg-slate-900/[0.04] hover:text-foreground dark:hover:bg-white/[0.06]',
}
/** A fixed deep green in both themes: white text on it stays above 4.5:1. */
const RELEASE = 'bg-[#047857] hover:bg-[#065f46] dark:bg-[#047857] dark:hover:bg-[#065f46]'

function ActionButton({ b, className }: { b: MilestoneButton; className?: string }) {
  const { open } = useActions()
  const button = (
    <Button
      variant={b.rank === 'outline' ? 'outline' : b.rank === 'quiet' ? 'ghost' : 'default'}
      className={cn(RANK[b.rank], PRESS, b.tone === 'release' && RELEASE, className)}
      disabled={!!b.disabledReason}
      onClick={() => b.request && open(b.request)}
    >
      {b.label}
    </Button>
  )
  if (!b.disabledReason) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-60">{b.disabledReason}</TooltipContent>
    </Tooltip>
  )
}

/* ================================================================ pieces */

const NODE: Record<MilestoneStatus, string> = {
  RELEASED: 'border-emerald-600/30 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30',
  SUBMITTED: 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-600',
  FUNDED: 'border-indigo-500/60 bg-white text-indigo-700 dark:bg-[#101015] dark:text-indigo-300',
  DISPUTED: 'border-amber-500/50 bg-amber-50 text-amber-800',
  PENDING_FUNDING: 'border-slate-900/[0.14] bg-white text-muted-foreground dark:border-white/[0.16] dark:bg-[#101015]',
  REFUNDED: 'border-rose-500/40 bg-rose-50 text-rose-700',
  CANCELLED: 'border-slate-900/[0.1] bg-white text-muted-foreground dark:border-white/[0.1] dark:bg-[#101015]',
}

/** 24 px timeline node: a tick once released, "!" in dispute, otherwise the milestone's number. */
function Node({ m }: { m: MilestoneResponse }) {
  return (
    <span className={cn('relative grid size-6 shrink-0 place-items-center rounded-full border text-[11.5px] leading-none font-medium tabular', NODE[m.status])} aria-hidden>
      {m.status === 'RELEASED' ? <Check className="size-3.5" strokeWidth={2.25} /> : m.status === 'DISPUTED' ? '!' : m.seq}
    </span>
  )
}

/** Pending › Funded › Submitted › Released, one 20 px line of type. */
function StageTrail({ status }: { status: MilestoneStatus }) {
  const steps = milestoneSteps(status)
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 text-xs leading-5" aria-label="Stage">
      {steps.map((s, i) => {
        const here = s.state === 'current' || s.state === 'branch' || (status === 'RELEASED' && i === steps.length - 1)
        return (
          <li key={s.key} aria-current={here ? 'step' : undefined} className="flex items-center gap-1.5">
            {i > 0 && (
              <span className="text-muted-foreground/60" aria-hidden>
                ›
              </span>
            )}
            <span
              className={cn(
                here ? 'font-medium' : s.state === 'done' ? 'text-foreground' : 'text-muted-foreground',
                here && (status === 'DISPUTED' ? ALERT : status === 'RELEASED' ? 'text-emerald-700' : status === 'REFUNDED' ? 'text-rose-700' : status === 'CANCELLED' ? '' : 'text-indigo-700 dark:text-indigo-300'),
              )}
            >
              {s.label}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/** The delivered file: the name opens the deliverable drawer, the arrow downloads it. */
function FileChip({ contract, m }: { contract: ContractDetail; m: MilestoneResponse }) {
  const { open } = useActions()
  if (!m.latestDeliverableId || !m.latestDeliverableName) return null
  const part = 'flex items-center outline-none transition-colors duration-150 ease-out hover:bg-slate-900/[0.04] focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset dark:hover:bg-white/[0.06]'
  return (
    <span className="inline-flex h-8 max-w-full min-w-0 items-stretch overflow-hidden rounded-lg border border-slate-900/[0.1] text-[13px] dark:border-white/[0.12]">
      <button type="button" onClick={() => open({ kind: 'deliverable', contract, milestone: m })} aria-label={`Deliverable: ${m.latestDeliverableName}`} className={cn(part, 'min-w-0 cursor-pointer gap-1.5 rounded-l-lg px-2.5')}>
        <FileText className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={STROKE} aria-hidden />
        <span className="truncate">{m.latestDeliverableName}</span>
      </button>
      <a href={api.deliverables.downloadUrl(m.latestDeliverableId)} aria-label={`Download ${m.latestDeliverableName}`} title="Download" className={cn(part, 'shrink-0 rounded-r-lg border-l border-slate-900/[0.08] px-2 text-muted-foreground hover:text-foreground dark:border-white/[0.1]')}>
        <Download className="size-3.5" strokeWidth={STROKE} aria-hidden />
      </a>
    </span>
  )
}

/* ================================================================ one milestone */

interface ItemProps {
  contract: ContractDetail
  m: MilestoneResponse
  user: SessionUser
  open: boolean
  onToggle: () => void
  pulse: boolean
  first: boolean
  last: boolean
}

function MilestoneItem({ contract, m, user, open, onToggle, pulse, first, last }: ItemProps) {
  const ref = useRef<HTMLLIElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    if (pulse) ref.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
  }, [pulse, reduce])

  // The file chip already opens the deliverable; a second button for it would only add noise.
  const buttons = milestoneButtons(contract, m, user).filter((b) => b.key !== 'deliverable')
  const receipt = buttons.find((b) => b.key === 'receipt')
  const status = rowStatus(m, contract, user)
  const auto = autoReleaseText(m)
  const hint = hintFor(m, contract, user, buttons)
  // From sm up Receipt lives in the header, open or closed, so toggling never moves the title or the amount.
  const onlyReceipt = !!receipt && buttons.length === 1 && !hint
  const cancelled = m.status === 'CANCELLED'
  const bodyId = `milestone-${m.id}-body`

  return (
    <li ref={ref} className={cn('relative transition-colors duration-500 ease-out', pulse && 'bg-indigo-500/[0.06] dark:bg-indigo-400/[0.08]')}>
      {/* The thread: 1 px through the node's centre, stopping at the first and last nodes. */}
      {!(first && last) && <span aria-hidden className={cn('absolute left-8 w-px -translate-x-1/2 bg-slate-900/[0.12] dark:bg-white/[0.14]', first ? 'top-7' : 'top-0', last ? 'h-7' : 'bottom-0')} />}
      {!first && <span aria-hidden className={cn('absolute top-0 right-0 left-14 border-t', RULE)} />}

      <div className="group relative flex items-start gap-3 px-5 py-3.5 transition-colors duration-150 ease-out hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02]">
        <span className="mt-0.5">
          <Node m={m} />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className={cn('text-[14.5px] leading-snug font-medium text-pretty', cancelled && 'text-muted-foreground')}>
            {/* The title button stretches over the row, so the whole row toggles; Receipt sits above it. */}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={open}
              aria-controls={open ? bodyId : undefined}
              className="cursor-pointer text-left outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring/60 focus-visible:after:ring-inset"
            >
              {m.title}
            </button>
          </h4>
          <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground tabular">
            <span className={cn(status.alert && ALERT)}>{status.word}</span>
            {/* Open, the body carries the dates; closed, the row has to say it all. */}
            {!open && status.detail && ` · ${status.detail}`}
          </p>
        </div>
        {receipt && <ActionButton b={receipt} className="relative z-10 -my-0.5 h-7 text-[13px] max-sm:hidden" />}
        <span className={cn('shrink-0 text-[14.5px] leading-snug font-medium tabular', cancelled && 'text-muted-foreground line-through')}>{formatInrShort(m.amountPaise)}</span>
        <ChevronDown className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground transition-[rotate] duration-150 ease-out motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={STROKE} aria-hidden />
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={bodyId} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : 0.15, ease: 'easeOut' }} className="overflow-hidden">
            <div className="space-y-3 pt-0.5 pr-5 pb-5 pl-14">
              {m.description && <p className="max-w-[65ch] text-sm leading-relaxed text-pretty text-muted-foreground">{m.description}</p>}
              <StageTrail status={m.status} />
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px] text-muted-foreground tabular">
                <span>
                  <span title={formatWhenFull(m.dueAt)}>{dueText(m)}</span>
                  {auto && <span title={formatWhenFull(m.reviewDeadline)}> · {auto}</span>}
                  {m.revisionCount > 0 && ` · ${m.revisionCount} of 2 change requests used`}
                </span>
                <FileChip contract={contract} m={m} />
              </div>
              <DeliveryProof url={m.deliverableUrl} notes={m.submissionNotes} className="max-w-xl" />
              {(buttons.length > 0 || hint) && (
                <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-1', onlyReceipt && 'sm:hidden')}>
                  {buttons.length > 0 && (
                    <div className={cn('flex flex-wrap items-center gap-1.5', buttons[0].rank === 'quiet' && '-ml-2.5')}>
                      {buttons.map((b) => (
                        <ActionButton key={b.key} b={b} className={b.key === 'receipt' ? 'sm:hidden' : undefined} />
                      ))}
                    </div>
                  )}
                  {hint && <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-pretty text-muted-foreground">{hint}</p>}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </li>
  )
}

/* ================================================================ the card */

export function MilestoneTimeline({ contract, user, linked, pulse }: { contract: ContractDetail; user: SessionUser; linked: number | null; pulse: boolean }) {
  const rows = [...contract.milestones].sort((a, b) => a.seq - b.seq)
  const lead = rows.some((m) => m.id === linked) ? linked : (leadMilestone(contract, user)?.id ?? null)
  // Rows the user opened or closed by hand. A new link starts over, so its milestone is always open.
  const [touched, setTouched] = useState<Record<number, boolean>>({})
  useEffect(() => {
    if (pulse) setTouched({})
  }, [pulse, linked])

  return (
    <section className={cn(SURFACE, 'overflow-hidden')} aria-labelledby="contract-milestones">
      <h3 id="contract-milestones" className={cn('border-b px-5 py-3.5 text-[15px] font-medium', RULE)}>
        Milestones
      </h3>
      <ol>
        {rows.map((m, i) => {
          const open = touched[m.id] ?? m.id === lead
          return (
            <MilestoneItem
              key={m.id}
              contract={contract}
              m={m}
              user={user}
              open={open}
              onToggle={() => setTouched((t) => ({ ...t, [m.id]: !open }))}
              pulse={pulse && linked === m.id}
              first={i === 0}
              last={i === rows.length - 1}
            />
          )
        })}
      </ol>
    </section>
  )
}
