import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, FileText, LockKeyhole, RotateCcw } from 'lucide-react'
import { cn } from 'cn'
import { formatInrShort } from '@/lib/api'
import { auditActionLabel } from '@/lib/domain'
import { useOnStage } from '@/lib/use-on-stage'
import { EASE_OUT } from '../site-config'
import { FOCUS } from './kit'

// Small working copies of each role's controls. Everything is local: nothing is sent anywhere.

const AMOUNT = 4_500_000 // ₹45,000 in paise

const ACTION = cn('inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors duration-150', FOCUS)
const SOLID = cn(ACTION, 'bg-indigo-600 text-white hover:bg-indigo-700')
const QUIET = cn(ACTION, 'border border-white/[0.12] text-zinc-200 hover:bg-white/[0.06]')

const TONE = { indigo: 'text-indigo-400', amber: 'text-amber-400', emerald: 'text-emerald-400' } as const

/** A dot (or an icon in its place) and a word. No box around it. */
function Status({ tone, icon, children }: { tone: keyof typeof TONE; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className={cn('inline-flex shrink-0 items-center gap-1.5 text-xs leading-5 font-medium whitespace-nowrap', TONE[tone])}>
      {icon ?? <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  )
}

/** Title row, the role's controls, and one line about what this role cannot do. */
function Workspace({ title, sub, status, locked, children }: { title: string; sub: string; status: ReactNode; locked: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm leading-5 font-medium text-zinc-100">{title}</p>
          <p className="text-[13px] leading-5 text-zinc-400">{sub}</p>
        </div>
        {status}
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-4 border-t border-white/[0.07] pt-4">{children}</div>
      <p className="mt-4 flex items-start gap-2 border-t border-white/[0.07] pt-4 text-[13px] leading-5 text-zinc-400">
        <LockKeyhole className="mt-[3px] size-3.5 shrink-0" aria-hidden />
        <span className="min-w-0">{locked}</span>
      </p>
    </>
  )
}

/** What a pressed control did, in the same 40px the button took. Reset takes the focus the pressed button had. */
function Outcome({ children, onReset }: { children: ReactNode; onReset: () => void }) {
  return (
    <div className="flex min-h-10 animate-in items-center justify-between gap-3 text-sm text-zinc-200 fade-in-0 [animation-duration:150ms]">
      <p role="status">{children}</p>
      <button type="button" autoFocus onClick={onReset} className={cn('-mr-2 inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-zinc-400 transition-colors hover:text-white', FOCUS)}>
        <RotateCcw className="size-3.5" aria-hidden /> Reset
      </button>
    </div>
  )
}

function FileRow({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-[13px] leading-5">
      <FileText className="size-4 shrink-0 text-zinc-400" strokeWidth={1.8} aria-hidden />
      <span className="min-w-0 truncate font-medium text-zinc-100">landing-v3.fig</span>
      <span className="ml-auto inline-flex shrink-0 items-center gap-1">{children}</span>
    </p>
  )
}

export function ClientPreview() {
  const [done, setDone] = useState<'approved' | 'changes' | null>(null)
  return (
    <Workspace
      title="Product landing page"
      sub="Milestone 1 of 3"
      status={done === 'approved' ? <Status tone="emerald">Released</Status> : done === 'changes' ? <Status tone="indigo">Funded</Status> : <Status tone="amber">Submitted</Status>}
      locked="Delivered files are read-only. A client can’t edit or replace them."
    >
      <p>
        <span className="block text-3xl leading-9 font-semibold tracking-tight text-white tabular-nums">{formatInrShort(AMOUNT)}</span>
        <span className="text-[13px] leading-5 text-zinc-400">{done === 'approved' ? 'Paid to Priya Nair’s wallet' : 'Locked in escrow for Priya Nair'}</span>
      </p>
      <FileRow>
        <span className="text-zinc-400">Download only</span>
      </FileRow>
      {/* The buttons keep their space (two rows on a phone) while the outcome shows over them. */}
      <div className="mt-auto grid grid-cols-[minmax(0,1fr)] *:[grid-area:1/1]">
        <div className={cn('flex flex-wrap gap-2', done && 'invisible')}>
          <button type="button" className={SOLID} onClick={() => setDone('approved')}>
            Approve &amp; release
          </button>
          <button type="button" className={QUIET} onClick={() => setDone('changes')}>
            Request change (2 left)
          </button>
        </div>
        {done && <Outcome onReset={() => setDone(null)}>{done === 'approved' ? 'Approved. This can’t be reversed.' : 'Sent back to Priya. 1 change left.'}</Outcome>}
      </div>
    </Workspace>
  )
}

const WINDOW = 72 * 3600
const LEFT_AT_START = 41 * 3600 + 12 * 60 + 36 // seconds

function ReviewWindow({ running }: { running: boolean }) {
  const [left, setLeft] = useState(LEFT_AT_START)
  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearInterval(t)
  }, [running])
  const two = (n: number) => String(n).padStart(2, '0')
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
        <span className="text-zinc-300">72h auto-release</span>
        <span className="font-medium text-amber-300 tabular-nums">
          {two(Math.floor(left / 3600))}:{two(Math.floor(left / 60) % 60)}:{two(left % 60)} left
        </span>
      </p>
      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/[0.1]" aria-hidden>
        <span className="block h-full origin-left rounded-full bg-amber-400" style={{ transform: `scaleX(${1 - left / WINDOW})` }} />
      </span>
    </div>
  )
}

/** Milestone 1 is already in review, so its clock runs; milestone 2 is funded, so it is the one that can be submitted. */
export function FreelancerPreview({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const onStage = useOnStage(host)
  const [sent, setSent] = useState(false)
  return (
    <Workspace title="Product landing page" sub="Milestone 1 of 3" status={<Status tone="amber">In review</Status>} locked="A freelancer can’t release their own payment. Approval or the clock does.">
      <div ref={host} className="space-y-4">
        <FileRow>
          <span className="inline-flex items-center gap-1 font-medium text-emerald-300">
            SHA-256 verified <Check className="size-3.5" aria-hidden />
          </span>
        </FileRow>
        <ReviewWindow running={active && onStage} />
      </div>
      <div className="mt-auto border-t border-white/[0.07] pt-4">
        <p className="flex items-center justify-between gap-3 text-[13px] leading-5">
          <span className="min-w-0 truncate font-medium text-zinc-100">Milestone 2 · Homepage build</span>
          {sent ? <Status tone="amber">In review</Status> : <Status tone="indigo">Funded</Status>}
        </p>
        <div className="mt-3">
          {sent ? (
            <Outcome onReset={() => setSent(false)}>Submitted. Its 72h clock is running.</Outcome>
          ) : (
            <button type="button" className={SOLID} onClick={() => setSent(true)}>
              Submit deliverable
            </button>
          )}
        </div>
      </div>
    </Workspace>
  )
}

const RULINGS = [
  { key: 'RELEASE', label: 'Release', done: 'Released to the freelancer. Final.' },
  { key: 'REFUND', label: 'Refund', done: 'Refunded to the client. Final.' },
] as const

/** All or nothing, as the server has it: a ruling is RELEASE or REFUND (DisputeService). */
export function ArbitratorPreview() {
  const [ruling, setRuling] = useState<0 | 1>(0)
  const [issued, setIssued] = useState(false)
  const shares = [
    { who: 'Freelancer', gets: ruling === 0, bar: 'bg-emerald-400' },
    { who: 'Client', gets: ruling === 1, bar: 'bg-indigo-400' },
  ]
  return (
    <Workspace
      title="Dispute on Milestone 1"
      sub={`${formatInrShort(AMOUNT)} ${issued ? 'settled' : 'frozen in escrow'}`}
      status={issued ? <Status tone="emerald">Resolved</Status> : <Status tone="amber">Open</Status>}
      locked="The full amount goes one way. Wallets and the ledger stay hidden."
    >
      <fieldset disabled={issued} className="relative grid grid-cols-2 rounded-lg border border-white/[0.1] bg-[#0B0B0F] p-1">
        <legend className="sr-only">Ruling</legend>
        <span
          aria-hidden
          className={cn('absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md border border-white/[0.12] bg-[#24242E] transition-[translate] duration-200 ease-out', ruling === 1 && 'translate-x-full')}
        />
        {RULINGS.map((r, i) => (
          <label
            key={r.key}
            className={cn(
              'relative flex h-9 items-center justify-center rounded-md text-[13px] font-medium transition-colors duration-150 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
              ruling === i ? 'text-white' : 'text-zinc-400',
              issued ? 'cursor-default' : 'cursor-pointer hover:text-zinc-200',
            )}
          >
            <input type="radio" name="ruling-preview" className="sr-only" checked={ruling === i} onChange={() => setRuling(i as 0 | 1)} />
            {r.label}
          </label>
        ))}
      </fieldset>
      <dl className="space-y-3">
        {shares.map((s) => (
          <div key={s.who}>
            <div className="flex items-baseline justify-between text-[13px] leading-5">
              <dt className="text-zinc-300">{s.who}</dt>
              <dd className={cn('font-medium tabular-nums transition-colors duration-150', s.gets ? 'text-white' : 'text-zinc-400')}>{formatInrShort(s.gets ? AMOUNT : 0)}</dd>
            </div>
            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-white/[0.1]" aria-hidden>
              <span className={cn('block h-full origin-left transition-transform duration-300 ease-out', s.bar)} style={{ transform: `scaleX(${s.gets ? 1 : 0})` }} />
            </span>
          </div>
        ))}
      </dl>
      <div className="mt-auto">
        {issued ? (
          <Outcome onReset={() => setIssued(false)}>{RULINGS[ruling].done}</Outcome>
        ) : (
          <button type="button" className={SOLID} onClick={() => setIssued(true)}>
            Issue final ruling
          </button>
        )}
      </div>
    </Workspace>
  )
}

const LOG = [
  ['Aarav Mehta', 'FUND'],
  ['Priya Nair', 'SUBMIT'],
  ['Aarav Mehta', 'REQUEST_CHANGES'],
  ['Priya Nair', 'SUBMIT'],
  ['Aarav Mehta', 'APPROVE'],
] as const
/** Each entry is a little later than the one before, however long the log runs. */
const loggedAt = (n: number) => new Date((9 * 3600 + n * 433) * 1000).toISOString().slice(11, 19)
const ROWS = 3
const ROW = 32 // px

/** New rows arrive on top every few seconds while somebody can see them. Hovering holds them still. */
function AuditLog({ running }: { running: boolean }) {
  const reduce = useReducedMotion()
  const [held, setHeld] = useState(false)
  const [tick, setTick] = useState(ROWS)
  const play = running && !held && !reduce
  useEffect(() => {
    if (!play) return
    const t = window.setInterval(() => setTick((n) => n + 1), 2800)
    return () => window.clearInterval(t)
  }, [play])
  // One extra row stays below the fold, so the last one slides out instead of vanishing.
  const rows = Array.from({ length: ROWS + 1 }, (_, i) => tick - i)
  return (
    <div className="relative overflow-hidden" style={{ height: ROWS * ROW }} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
      {rows.map((n, i) => {
        const [who, action] = LOG[n % LOG.length]
        return (
          <motion.p
            key={n}
            aria-hidden={i === ROWS || undefined}
            initial={{ y: -ROW, opacity: 0 }}
            animate={{ y: i * ROW, opacity: i === ROWS ? 0 : 1 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="absolute inset-x-0 top-0 flex h-8 items-center gap-2 border-t border-white/[0.06] text-[13px]"
          >
            <span className="min-w-0 flex-1 truncate text-zinc-400">
              <span className="text-zinc-100">{who}</span> {auditActionLabel(action).replace(/^./, (c) => c.toLowerCase())}
            </span>
            <span className="shrink-0 font-mono text-xs text-zinc-400">{loggedAt(n)}</span>
          </motion.p>
        )
      })}
    </div>
  )
}

export function AdminPreview({ active }: { active: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const onStage = useOnStage(host)
  const total = formatInrShort(13_500_000)
  return (
    <Workspace
      title="Ledger health"
      sub="0 unbalanced, 0 mismatched"
      status={
        <Status tone="emerald" icon={<Check className="size-3.5" aria-hidden />}>
          Balanced
        </Status>
      }
      locked={
        <>
          Edit / Approve controls: <span className="font-medium text-zinc-200">Locked</span>
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-lg border border-white/[0.08] bg-[#0B0B0F] px-4 py-3">
        <p>
          <span className="block text-[13px] leading-5 text-zinc-400">Debits</span>
          <span className="block text-lg leading-6 font-semibold text-white tabular-nums">{total}</span>
        </p>
        <span className="text-lg text-emerald-300">=</span>
        <p className="text-right">
          <span className="block text-[13px] leading-5 text-zinc-400">Credits</span>
          <span className="block text-lg leading-6 font-semibold text-white tabular-nums">{total}</span>
        </p>
      </div>
      <div ref={host} className="mt-auto">
        <p className="mb-1 text-[13px] leading-5 text-zinc-400">Audit log</p>
        <AuditLog running={active && onStage} />
      </div>
    </Workspace>
  )
}
