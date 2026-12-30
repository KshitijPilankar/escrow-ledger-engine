import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion'
import {
  AlertCircle,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  Printer,
  Scale,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { BrandMark } from '@/components/brand'
import { DeliveryProof } from '@/components/delivery-proof'
import { FileProof } from '@/components/file-proof'
import { HoldToConfirmButton } from '@/components/motion/HoldToConfirmButton'
import { MagneticDropZone } from '@/components/motion/MagneticDropZone'
import { ReceiptPrinter } from '@/components/motion/ReceiptPrinter'
import { SuccessCheckmark } from '@/components/motion/SuccessCheckmark'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import { GLIDE } from '@/lib/motion'
import { cachedSettings } from '../settings/model'
import { CTA } from '../shell-kit'
import {
  api,
  firstName,
  formatCountdown,
  formatInrShort,
  formatWhen,
  formatWhenFull,
  isApiError,
  newIdempotencyKey,
  parseInrToPaise,
  statusLabel,
  type ContractDetail,
  type DisputeResolution,
  type MilestoneDisputeView,
  type MilestoneResponse,
} from '@/lib/api'
import { fileKind, formatBytes, receiptReference } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { loadCheckout, openCheckout, paymentsNote, usePaymentsConfig } from '@/lib/razorpay'
import { useWorkspace } from '@/lib/workspace'
import { stampLine } from '../payments/model'

/* ================================================================ request types */

export interface ConfirmSpec {
  title: string
  description: ReactNode
  amountPaise?: number
  confirmLabel: string
  tone?: 'destructive' | 'success'
  /** Receives the idempotency key for this intent (reused on a retryable failure). */
  run: (key: string) => Promise<unknown>
  /** Set on funding: with Razorpay on, Checkout takes the place of `run`. */
  checkout?: { milestoneId: number; title: string }
  successTitle: string
  successBody?: string
  /** Irreversible: the confirm button has to be held. */
  hold?: boolean
  /** Money moves into or out of escrow: print its receipt when done. */
  receipt?: ReceiptSpec
}

export interface ReceiptSpec {
  kind: 'FUND' | 'RELEASE' | 'REFUND'
  milestoneId: number
  title: string
}

export type ActionRequest =
  | { kind: 'confirm'; spec: ConfirmSpec }
  | { kind: 'create-contract' }
  | { kind: 'add-milestone'; contract: ContractDetail }
  | { kind: 'upload'; contract: ContractDetail; milestone: MilestoneResponse }
  | { kind: 'dispute'; contract: ContractDetail; milestone: MilestoneResponse }
  | { kind: 'resolve'; contract: ContractDetail; milestone: MilestoneResponse }
  | { kind: 'share'; contract: ContractDetail }
  | { kind: 'receipt'; contract: ContractDetail; milestone: MilestoneResponse }
  | { kind: 'printed'; receipt: ReceiptSpec; amountPaise: number; successTitle: string }
  | { kind: 'deliverable'; contract: ContractDetail; milestone: MilestoneResponse }
  | { kind: 'disputes'; contract: ContractDetail; milestone: MilestoneResponse }

interface ActionsContextValue {
  open: (req: ActionRequest) => void
}

const ActionsContext = createContext<ActionsContextValue | null>(null)

export function useActions(): ActionsContextValue {
  const ctx = useContext(ActionsContext)
  if (!ctx) throw new Error('useActions must be used inside <ActionsProvider>')
  return ctx
}

/** One idempotency key per user intent: kept across retryable failures, replaced after a definite answer. */
function useIntentKey() {
  const ref = useRef(newIdempotencyKey())
  return {
    current: () => ref.current,
    settle: (err: unknown) => {
      if (!(isApiError(err) && err.retryable)) ref.current = newIdempotencyKey()
    },
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Nothing was changed.'
}

function InlineError({ message }: { message: string }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4, transition: { duration: 0.14 } }} transition={{ duration: 0.18, ease: 'easeOut' }}>
          <div role="alert" className="flex gap-2 rounded-lg border border-destructive/20 bg-destructive/5 p-2.5 text-sm text-destructive">
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{message}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/* ================================================================ provider */

export function ActionsProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<ActionRequest | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [instance, setInstance] = useState(0)
  const clearTimer = useRef<number | undefined>(undefined)

  // No dialog here has a Radix trigger, so remember what opened it and hand keyboard focus back.
  const opener = useRef<HTMLElement | null>(null)

  const open = useCallback((next: ActionRequest) => {
    window.clearTimeout(clearTimer.current)
    const from = document.activeElement
    if (from instanceof HTMLElement && !from.closest('[role=dialog],[role=alertdialog]')) opener.current = from
    setReq(next)
    setInstance((n) => n + 1)
    setIsOpen(true)
  }, [])

  const close = useCallback(() => {
    setIsOpen(false)
    // Let the exit animation play before unmounting the content.
    clearTimer.current = window.setTimeout(() => {
      setReq(null)
      // After the content has unmounted. The opener may be gone (the action changed its row); then leave focus be.
      clearTimer.current = window.setTimeout(() => {
        if (document.activeElement === document.body && opener.current?.isConnected) opener.current.focus()
      }, 50)
    }, 220)
  }, [])

  const value = useMemo(() => ({ open }), [open])
  const onOpenChange = (o: boolean) => (o ? setIsOpen(true) : close())

  let body: ReactNode = null
  if (req) {
    switch (req.kind) {
      case 'confirm':
        body = <ConfirmDialog key={instance} onClose={close} spec={req.spec} />
        break
      case 'create-contract':
        body = <CreateContractDialog key={instance} onClose={close} />
        break
      case 'add-milestone':
        body = <AddMilestoneDialog key={instance} onClose={close} contract={req.contract} />
        break
      case 'upload':
        body = <UploadDialog key={instance} onClose={close} contract={req.contract} milestone={req.milestone} />
        break
      case 'dispute':
        body = <DisputeDialog key={instance} onClose={close} contract={req.contract} milestone={req.milestone} />
        break
      case 'resolve':
        body = <ResolveDialog key={instance} onClose={close} contract={req.contract} milestone={req.milestone} />
        break
      case 'share':
        body = <ShareInviteDialog key={instance} onClose={close} contract={req.contract} />
        break
      case 'receipt':
        body = <ReceiptDialog key={instance} onClose={close} contract={req.contract} milestone={req.milestone} />
        break
      case 'printed':
        body = <Settled key={instance} onClose={close} title={req.successTitle} receipt={req.receipt} amountPaise={req.amountPaise} />
        break
      case 'deliverable':
      case 'disputes':
        body = null
        break
    }
  }

  const isSheet = req?.kind === 'deliverable' || req?.kind === 'disputes'

  return (
    <ActionsContext.Provider value={value}>
      {children}
      <Dialog open={isOpen && !!req && !isSheet} onOpenChange={onOpenChange}>
        {req && !isSheet && (
          <DialogContent className={cn('gap-5 p-5 sm:max-w-md', req.kind === 'receipt' && 'sm:max-w-2xl', req.kind === 'share' && 'sm:max-w-lg')}>
            {body}
          </DialogContent>
        )}
      </Dialog>
      <Sheet open={isOpen && isSheet} onOpenChange={onOpenChange}>
        {req?.kind === 'deliverable' && <DeliverableSheet key={instance} contract={req.contract} milestone={req.milestone} />}
        {req?.kind === 'disputes' && <DisputesSheet key={instance} contract={req.contract} milestone={req.milestone} />}
      </Sheet>
    </ActionsContext.Provider>
  )
}

/* ================================================================ after the money has moved */

/** How long "✓ Confirmed" stays on the held button before the receipt takes over. */
const CONFIRMED_MS = 700

/** The check, then the receipt printing with the ledger's own entry number and time. */
function Settled({ title, body, receipt, amountPaise, onClose }: { title: string; body?: string; receipt?: ReceiptSpec; amountPaise?: number; onClose: () => void }) {
  const { data } = useWorkspace()
  const rows = data?.ledger
  const row = receipt ? rows?.filter((r) => r.milestoneId === receipt.milestoneId && r.type === receipt.kind).sort((a, b) => b.transactionId - a.transactionId)[0] : undefined
  const { user } = useSession()
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, ease: 'easeOut' }} className="flex flex-col items-center text-center" role="status">
      <DialogTitle className="sr-only">{title}</DialogTitle>
      <DialogDescription className="sr-only">{body ?? 'Escrow receipt'}</DialogDescription>
      <SuccessCheckmark />
      <p className="mt-3 font-heading text-lg font-medium">{title}</p>
      {body && <p className="mt-1 text-sm text-muted-foreground">{body}</p>}
      {receipt && amountPaise !== undefined && (
        <div className="mt-4 w-full">
          <ReceiptPrinter
            kind={receipt.kind}
            title={receipt.title}
            amountPaise={amountPaise}
            // An arbitrator decides but cannot read the ledger.
            entryId={user?.role === 'ARBITRATOR' ? undefined : (row?.transactionId ?? null)}
            at={row?.createdAt ?? null}
          />
        </div>
      )}
      <Button variant="outline" onClick={onClose} className="mt-5 h-11 w-full" autoFocus>
        Done
      </Button>
    </motion.div>
  )
}

/* ================================================================ confirm (every money action) */

function ConfirmDialog({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const { user } = useSession()
  const intent = useIntentKey()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const { open } = useActions()
  const payments = usePaymentsConfig()
  const viaRazorpay = !!spec.checkout && !!payments?.enabled

  /** False when Razorpay is off, so the caller funds the simulated way. */
  async function payThroughRazorpay(): Promise<boolean> {
    if (!spec.checkout || !user || !(await api.payments.config()).enabled) return false
    const order = await api.payments.order(spec.checkout.milestoneId, intent.current())
    await loadCheckout()
    const milestoneTitle = spec.checkout.title
    onClose()
    // Once the dialog has finished closing, or its focus trap blocks Checkout.
    const { receipt, amountPaise, successTitle } = spec
    const onFunded = receipt && amountPaise !== undefined ? () => open({ kind: 'printed', receipt, amountPaise, successTitle }) : undefined
    window.setTimeout(() => openCheckout({ order, milestoneTitle, customer: user, onSettled: () => void refresh(), onFunded }), 350)
    return true
  }

  async function confirm(): Promise<boolean> {
    setBusy(true)
    setError('')
    try {
      if (await payThroughRazorpay()) return true
      await spec.run(intent.current())
      void refresh()
      if (spec.receipt) {
        window.setTimeout(() => setDone(true), spec.hold ? CONFIRMED_MS : 0)
      } else {
        toast.success(spec.successTitle, { description: spec.successBody })
        onClose()
      }
      return true
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
      if (isApiError(err) && err.code === 'INVALID_TRANSITION') void refresh()
      return false
    } finally {
      setBusy(false)
    }
  }

  if (done) return <Settled title={spec.successTitle} body={spec.successBody} receipt={spec.receipt} amountPaise={spec.amountPaise} onClose={onClose} />

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">{spec.title}</DialogTitle>
        <DialogDescription className="leading-relaxed">{spec.description}</DialogDescription>
      </DialogHeader>
      {spec.amountPaise !== undefined && (
        <div className="rounded-xl border bg-muted/50 px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">Amount</p>
          <p className="font-heading text-2xl font-medium tabular">{formatInrShort(spec.amountPaise)}</p>
        </div>
      )}
      {viaRazorpay && (
        <p className="text-sm text-muted-foreground">
          You’ll pay through Razorpay next.{payments.testMode && ' Test mode: no real money moves.'}
        </p>
      )}
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className={cn('h-9', spec.hold && 'h-11 sm:mr-auto')}>
          Not now
        </Button>
        {spec.hold ? (
          <HoldToConfirmButton tone="success" onConfirm={confirm}>
            {error && !busy ? 'Hold to try again' : spec.confirmLabel}
          </HoldToConfirmButton>
        ) : (
          <Button onClick={() => void confirm()} disabled={busy} variant={spec.tone ?? 'default'} className="h-9">
            {busy && <Loader2 className="animate-spin" aria-hidden />}
            {error && !busy ? 'Try again' : spec.confirmLabel}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

/* ================================================================ create contract */

function CreateContractDialog({ onClose }: { onClose: () => void }) {
  const { refresh } = useWorkspace()
  const [title, setTitle] = useState('')
  const [email, setEmail] = useState('')
  const { user } = useSession()
  // The default saved in Settings (days), read each time the dialog opens.
  const [preset] = useState(() => {
    const days = user ? Number(cachedSettings(user.id)?.reviewDays ?? 3) : 3
    return String((days > 0 ? days : 3) * 24)
  })
  const [hours, setHours] = useState(preset)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError('Give the contract a short title, like “Website redesign”.')
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError('Enter the freelancer’s account email.')
    setBusy(true)
    setError('')
    try {
      const c = await api.contracts.create({ title: title.trim(), freelancerEmail: email.trim(), reviewWindowHours: Number(hours) })
      toast.success('Contract created', { description: `${c.freelancerName} needs to accept it before you can lock funds.` })
      void refresh()
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="contents" noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">New contract</DialogTitle>
        <DialogDescription>Invite a freelancer by email. You add milestones and lock money after they accept.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="cc-title">Project title</Label>
          <Input id="cc-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Brand identity for Chai Point" className="h-10" autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cc-email">Freelancer’s email</Label>
          <Input id="cc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="priya@example.com" className="h-10" aria-describedby="cc-email-help" />
          <p id="cc-email-help" className="text-xs text-muted-foreground">
            Use a registered freelancer account email on this workspace
          </p>
        </div>
        <div className="space-y-1.5">
          <Label id="cc-hours-label">Review window</Label>
          <ReviewWindowControl value={hours} preset={preset} onChange={setHours} />
          <p className="text-xs text-muted-foreground">How long you get to review each delivery before it releases on its own.</p>
        </div>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button type="button" variant="outline" onClick={onClose} className="h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className={CTA}>
          {busy && <Loader2 className="animate-spin" aria-hidden />} Create contract
        </Button>
      </DialogFooter>
    </form>
  )
}

/** ₹1 crore in paise. The server enforces the same limit (Milestone.MAX_AMOUNT_PAISE). */
const MAX_MILESTONE_PAISE = 1_000_000_000

const REVIEW_HOURS = ['24', '48', '72', '120'] as const

/** Segmented control for the review window: one hairline track, a highlight that glides to the pick, arrow keys move it. */
function ReviewWindowControl({ value, preset, onChange }: { value: string; preset: string; onChange: (h: string) => void }) {
  // A saved default of 7 or 14 days gets its own segment.
  const options = [...new Set<string>([...REVIEW_HOURS, preset])].sort((a, b) => Number(a) - Number(b))
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function onKeyDown(e: React.KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + options.length) % options.length
    onChange(options[next])
    refs.current[next]?.focus()
  }
  return (
    <LayoutGroup id="cc-hours">
      <div className="grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border bg-muted/60 p-0.5 dark:border-white/[0.08] dark:bg-white/[0.02]" role="radiogroup" aria-labelledby="cc-hours-label">
        {options.map((h, i) => {
          const on = value === h
          return (
            <button
              type="button"
              key={h}
              ref={(el) => {
                refs.current[i] = el
              }}
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(h)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                'relative h-8 rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {on && <motion.span layoutId="cc-hours-active" transition={GLIDE} className="absolute inset-0 rounded-md bg-card shadow-xs ring-1 ring-border dark:bg-white/[0.08] dark:shadow-none dark:ring-white/[0.08]" aria-hidden />}
              <span className="relative tabular">{h}h</span>
            </button>
          )
        })}
      </div>
    </LayoutGroup>
  )
}

/* ================================================================ add milestone */

function defaultDue(): string {
  const d = new Date(Date.now() + 7 * 86_400_000)
  d.setHours(18, 0, 0, 0)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function AddMilestoneDialog({ contract, onClose }: { contract: ContractDetail; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [due, setDue] = useState(defaultDue)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const paise = parseInrToPaise(amount)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return setError('Name the milestone, like “First draft of the logo”.')
    if (!paise || paise <= 0) return setError('Enter an amount greater than ₹0, like 15,000.')
    if (paise > MAX_MILESTONE_PAISE) return setError('A milestone can be at most ₹1,00,00,000.')
    const dueDate = new Date(due)
    if (Number.isNaN(dueDate.getTime()) || dueDate.getTime() <= Date.now()) return setError('Pick a due date in the future.')
    setBusy(true)
    setError('')
    try {
      await api.contracts.addMilestone(contract.id, {
        title: title.trim(),
        description: description.trim() || undefined,
        amountPaise: paise,
        dueAt: dueDate.toISOString(),
      })
      toast.success('Milestone added', { description: `${formatInrShort(paise)} · lock it when you’re ready.` })
      void refresh()
      onClose()
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="contents" noValidate>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Add a milestone</DialogTitle>
        <DialogDescription>To “{contract.title}”. Nothing is charged until you lock the funds.</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="am-title">What will be delivered</Label>
          <Input id="am-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Logo concepts (3 options)" className="h-10" autoFocus />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="am-desc">
            Details <span className="font-normal text-muted-foreground">(optional)</span>
          </Label>
          <Textarea id="am-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Formats, sizes, number of revisions…" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="am-amount">Amount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-sm font-semibold text-muted-foreground">₹</span>
              <Input id="am-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="15,000" className="h-10 pl-7 tabular" />
            </div>
            <p className="text-xs text-muted-foreground tabular">{paise ? formatInrShort(paise) : 'Up to 2 decimals'}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="am-due">Due</Label>
            <Input id="am-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="h-10" />
            <p className="text-xs text-muted-foreground">{formatWhen(new Date(due))}</p>
          </div>
        </div>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button type="button" variant="outline" onClick={onClose} className="h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-9">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Add milestone
        </Button>
      </DialogFooter>
    </form>
  )
}

/* ================================================================ upload deliverable (multipart) */

const MAX_BYTES = 10 * 1024 * 1024
const MAX_NOTES = 2000

/** The same rule as the server: a full http or https link with no sign-in part. */
function isWebLink(value: string): boolean {
  if (!/^https?:\/\/[^\s\\]+$/i.test(value)) return false
  try {
    const link = new URL(value)
    return !link.username && !link.password
  } catch {
    return false
  }
}

function UploadDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const link = url.trim()

  function choose(f: File | null) {
    setError('')
    if (!f) return setFile(null)
    if (f.size === 0) return setError('That file is empty. Choose the finished file.')
    if (f.size > MAX_BYTES) return setError('That file is over 10 MB. Choose a smaller one or compress it.')
    setFile(f)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!file && !link) return setError('Attach a file or add a link to your work.')
    if (link && !isWebLink(link)) return setError('Enter a full link that starts with http:// or https://')
    setBusy(true)
    setError('')
    try {
      const d = await api.milestones.uploadDeliverable(milestone.id, { file, url: link, notes: notes.trim() }, intent.current())
      toast.success('Delivered for review', {
        description: `${firstName(contract.clientName)} has until ${formatWhen(d.reviewDeadline)} to review.`,
      })
      void refresh()
      onClose()
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Upload your deliverable</DialogTitle>
        <DialogDescription>
          For “{milestone.title}”. {firstName(contract.clientName)} gets {contract.reviewWindowHours} hours to review. If they don’t respond, {formatInrShort(milestone.amountPaise)} releases to you
          automatically.
        </DialogDescription>
      </DialogHeader>
      <MagneticDropZone file={file} onFile={choose} hint="Any file type, up to 10 MB" note="Sealed on upload. We’ll know if this file ever changes." />
      <div className="space-y-1.5">
        <Label htmlFor="up-url">
          Live preview or link <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Input
          id="up-url"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => {
            setError('')
            setUrl(e.target.value)
          }}
          maxLength={500}
          placeholder="https://staging.example.com or GitHub / Drive link"
          className="h-11"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="up-notes">
          Delivery notes <span className="font-normal text-muted-foreground">(optional)</span>
        </Label>
        <Textarea id="up-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={MAX_NOTES} placeholder="What you delivered, and any credentials or instructions" aria-describedby="up-notes-help" className="max-h-40" />
        <p id="up-notes-help" className="flex justify-between gap-3 text-xs text-muted-foreground">
          <span>Kept on record. An arbitrator can read it in a dispute.</span>
          <span className="shrink-0 tabular">
            {notes.length}/{MAX_NOTES}
          </span>
        </p>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy || (!file && !link)} className="h-9">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />} Submit for review
        </Button>
      </DialogFooter>
    </form>
  )
}

/* ================================================================ open dispute */

function DisputeDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(): Promise<boolean> {
    if (reason.trim().length < 10) {
      setError('Explain what went wrong in a sentence or two, so the arbitrator can decide fairly.')
      return false
    }
    setBusy(true)
    setError('')
    try {
      await api.milestones.openDispute(milestone.id, reason.trim(), intent.current())
      toast.success('Dispute opened', { description: 'An arbitrator will review it. The money stays locked until then.' })
      void refresh()
      window.setTimeout(onClose, CONFIRMED_MS)
      return true
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
          <Scale className="size-5 text-amber-600" aria-hidden /> Open a dispute
        </DialogTitle>
        <DialogDescription>
          {formatInrShort(milestone.amountPaise)} for “{milestone.title}” stays locked while a neutral arbitrator reviews {contract.clientName} and {contract.freelancerName}’s case. Their decision is final.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="dp-reason">What went wrong?</Label>
        <Textarea id="dp-reason" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The delivered files don’t match the brief we agreed on: …" aria-describedby="dp-count" autoFocus />
        <p id="dp-count" className="text-xs text-muted-foreground tabular">
          {reason.trim().length >= 10 ? 'Looks good.' : `${10 - reason.trim().length} more characters needed.`}
        </p>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-11 sm:mr-auto">
          Cancel
        </Button>
        <HoldToConfirmButton tone="warning" onConfirm={submit}>
          Hold to open dispute
        </HoldToConfirmButton>
      </DialogFooter>
    </>
  )
}

/* ================================================================ arbitrator: resolve */

function ResolveDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [dispute, setDispute] = useState<MilestoneDisputeView | null>(null)
  const [loadError, setLoadError] = useState('')
  const [resolution, setResolution] = useState<DisputeResolution | null>(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  useEffect(() => {
    api.milestones
      .disputes(milestone.id)
      .then((rows) => {
        const open = rows.find((r) => r.status === 'OPEN') ?? null
        setDispute(open)
        if (!open) setLoadError('There is no open dispute on this milestone any more. Refresh to see the latest.')
      })
      .catch((err) => setLoadError(errorText(err)))
  }, [milestone.id])

  async function submit(): Promise<boolean> {
    if (!dispute || !resolution || !notes.trim()) return false
    setBusy(true)
    setError('')
    try {
      await api.disputes.resolve(dispute.id, resolution, notes.trim(), intent.current())
      void refresh()
      window.setTimeout(() => setDone(true), CONFIRMED_MS)
      return true
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  const payee = resolution === 'RELEASE' ? contract.freelancerName : contract.clientName

  if (done && resolution) {
    return (
      <Settled
        title="Decision recorded"
        body={`${formatInrShort(milestone.amountPaise)} ${resolution === 'RELEASE' ? 'released' : 'refunded'} to ${payee}.`}
        receipt={{ kind: resolution, milestoneId: milestone.id, title: milestone.title }}
        amountPaise={milestone.amountPaise}
        onClose={onClose}
      />
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Decide this dispute</DialogTitle>
        <DialogDescription>
          “{milestone.title}” in “{contract.title}” · {formatInrShort(milestone.amountPaise)}
        </DialogDescription>
      </DialogHeader>
      {!dispute && !loadError && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the case…
        </div>
      )}
      {loadError && <InlineError message={loadError} />}
      {dispute && (
        <>
          <div className="rounded-xl border bg-amber-50/60 p-3 text-sm">
            <p className="text-xs font-semibold text-amber-800">
              {dispute.openedByName} wrote · {formatWhen(dispute.openedAt)}
            </p>
            <p className="mt-1 leading-relaxed">{dispute.reason}</p>
            {dispute.latestDeliverableId && dispute.latestDeliverableName && (
              <a href={api.deliverables.downloadUrl(dispute.latestDeliverableId)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent-foreground hover:underline">
                <Download className="size-3.5" aria-hidden /> {dispute.latestDeliverableName} ({formatBytes(dispute.latestDeliverableSizeBytes)})
              </a>
            )}
            <DeliveryProof url={dispute.deliverableUrl} notes={dispute.submissionNotes} className="mt-3 bg-card" />
          </div>
          <RadioGroup value={resolution ?? ''} onValueChange={(v) => setResolution(v as DisputeResolution)} className="grid-cols-2" aria-label="Decision">
            <RadioCard value="RELEASE">
              <span className="block text-sm font-semibold">Release</span>
              <span className="block text-xs text-muted-foreground">Pay {firstName(contract.freelancerName)}</span>
            </RadioCard>
            <RadioCard value="REFUND">
              <span className="block text-sm font-semibold">Refund</span>
              <span className="block text-xs text-muted-foreground">Return to {firstName(contract.clientName)}</span>
            </RadioCard>
          </RadioGroup>
          <div className="space-y-1.5">
            <Label htmlFor="rs-notes">
              Reasoning <span className="font-normal text-muted-foreground">(shown to both sides)</span>
            </Label>
            <Textarea id="rs-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="The delivered files meet the brief because…" required />
            <p className="text-xs text-muted-foreground">{resolution && notes.trim() ? 'This decision is final and can’t be changed.' : 'Choose an outcome and give your reasoning to continue.'}</p>
          </div>
        </>
      )}
      <InlineError message={error} />
      <DialogFooter className="-mx-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-11 sm:mr-auto">
          Cancel
        </Button>
        <HoldToConfirmButton onConfirm={submit} disabled={!dispute || !resolution || !notes.trim()}>
          {resolution ? `Hold to ${resolution === 'RELEASE' ? 'release' : 'refund'} ${formatInrShort(milestone.amountPaise)}` : 'Hold to confirm decision'}
        </HoldToConfirmButton>
      </DialogFooter>
    </>
  )
}

/* ================================================================ WhatsApp invite */

export function inviteText(contract: ContractDetail): string {
  const live = contract.milestones.filter((m) => m.status !== 'CANCELLED')
  const total = live.reduce((s, m) => s + m.amountPaise, 0)
  const lines = [
    `Protected payment on Milestone Escrow`,
    ``,
    `Project: ${contract.title}`,
    `Client: ${contract.clientName}`,
    `Freelancer: ${contract.freelancerName}`,
    live.length ? `Total: ${formatInrShort(total)} across ${live.length} milestone${live.length === 1 ? '' : 's'}` : `Milestones: to be added`,
    ...live.map((m) => `  ${m.seq}. ${m.title} · ${formatInrShort(m.amountPaise)} · due ${formatWhen(m.dueAt)}`),
    ``,
    `Each milestone is locked in escrow before work starts. Review window: ${contract.reviewWindowHours} hours, then it releases automatically.`,
    ``,
    `Open it: ${window.location.origin}/app/login`,
  ]
  return lines.join('\n')
}

function ShareInviteDialog({ contract, onClose }: { contract: ContractDetail; onClose: () => void }) {
  const text = useMemo(() => inviteText(contract), [contract])
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('Your browser blocked copying. Select the text and copy it by hand.', { duration: 6000 })
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
          <MessageCircle className="size-5 text-emerald-600" aria-hidden /> Share a WhatsApp invite
        </DialogTitle>
        <DialogDescription>Includes milestone names, amounts and due dates. Check before you send.</DialogDescription>
      </DialogHeader>
      <div className="relative rounded-2xl bg-[#e7f6e9] p-3 dark:bg-[#0f1d16]">
        <pre className="max-h-72 overflow-auto rounded-xl rounded-tl-sm bg-card p-3.5 font-sans text-[13px] leading-relaxed whitespace-pre-wrap shadow-sm">{text}</pre>
      </div>
      <DialogFooter className="-mx-5 p-4">
        <Button variant="outline" onClick={copy} className="h-9">
          {copied ? <Check className="text-emerald-600" aria-hidden /> : <Copy aria-hidden />} {copied ? 'Copied' : 'Copy text'}
        </Button>
        <Button asChild className="h-9 bg-[#25D366] text-[#0b3d1f] hover:bg-[#1fbf5b]">
          <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => window.setTimeout(onClose, 300)}>
            <MessageCircle aria-hidden /> Open WhatsApp
          </a>
        </Button>
      </DialogFooter>
    </>
  )
}

/* ================================================================ printable receipt */

function ReceiptDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const note = paymentsNote(usePaymentsConfig())
  const { data } = useWorkspace()
  const released = milestone.status === 'RELEASED'
  const tx = data?.ledger?.find((r) => r.milestoneId === milestone.id && r.type === (released ? 'RELEASE' : 'REFUND')) ?? null
  const fund = data?.ledger?.find((r) => r.milestoneId === milestone.id && r.type === 'FUND') ?? null
  const reference = receiptReference([contract.title, milestone.seq, milestone.title, milestone.createdAt, milestone.amountPaise])
  const payee = released ? contract.freelancerName : contract.clientName
  const [generated] = useState(() => new Date())

  const row = (label: string, value: ReactNode) => (
    <div className="grid grid-cols-1 gap-x-3 gap-y-0.5 border-b border-dashed py-2.5 text-sm last:border-0 sm:grid-cols-[150px_1fr]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 font-medium break-words">{value}</dd>
    </div>
  )

  return (
    <>
      <DialogTitle className="sr-only">Escrow proof receipt</DialogTitle>
      <DialogDescription className="sr-only">A printable certificate of this milestone’s settlement.</DialogDescription>
      <div className="print-receipt overflow-hidden rounded-xl border bg-card">
        <div className="flex items-start justify-between gap-4 border-b bg-slate-50 px-6 py-5">
          <div className="flex items-center gap-3">
            <BrandMark className="size-10" filled />
            <div>
              <p className="font-heading text-lg font-medium">Escrow Proof Receipt</p>
              <p className="text-xs text-muted-foreground">Milestone Escrow · Statement of settlement</p>
            </div>
          </div>
          <div className="text-right">
            <span
              className={cn(
                'inline-block -rotate-3 rounded-md border-2 px-2 py-0.5 text-xs font-medium tracking-widest uppercase',
                released ? 'border-emerald-600 text-emerald-700' : 'border-rose-600 text-rose-700',
              )}
            >
              {released ? 'Released' : 'Refunded'}
            </span>
          </div>
        </div>
        <div className="px-6 py-4">
          <p className="text-xs font-medium text-muted-foreground">{released ? 'Paid to freelancer' : 'Refunded to client'}</p>
          <p className="font-heading text-3xl font-medium tabular">{formatInrShort(milestone.amountPaise)}</p>
          <dl className="mt-3">
            {row('Receipt reference', reference)}
            {row('Contract', contract.title)}
            {row('Milestone', `${milestone.seq}. ${milestone.title}`)}
            {row('Client', contract.clientName)}
            {row('Freelancer', contract.freelancerName)}
            {row('Money moved', `Escrow → ${payee}’s wallet`)}
            {row('Locked on', fund ? formatWhenFull(fund.createdAt) : '—')}
            {row('Settled on', tx ? formatWhenFull(tx.createdAt) : '—')}
            {row(
              'Settled by',
              !tx
                ? '—'
                : tx.actorId === null
                  ? 'Platform · auto-release after the review window'
                  : tx.actorId === contract.clientId
                    ? `${contract.clientName} · ${released ? 'approval' : 'reclaim after the due date'}`
                    : 'Arbitrator decision',
            )}
            {row('Deliverable', milestone.latestDeliverableName ? `${milestone.latestDeliverableName} (${formatBytes(milestone.latestDeliverableSizeBytes)})` : milestone.deliverableUrl ? 'Link only' : 'None uploaded')}
            {milestone.deliverableUrl && row('Delivery link', <span className="break-all">{milestone.deliverableUrl}</span>)}
            {milestone.latestDeliverableSha256 && row('File check', 'File verified at upload')}
          </dl>
        </div>
        <div className="border-t bg-slate-50 px-6 py-3 text-xs text-muted-foreground">
          {note && `${note} · `}Amounts in Indian rupees · Generated {formatWhenFull(generated)}
        </div>
      </div>
      <DialogFooter className="no-print -mx-5 p-4">
        <Button variant="outline" onClick={onClose} className="h-9">
          Close
        </Button>
        <Button onClick={() => window.print()} className="h-9">
          <Printer aria-hidden /> Print or save as PDF
        </Button>
      </DialogFooter>
    </>
  )
}

/* ================================================================ drawers */

function DeliverableSheet({ contract, milestone }: { contract: ContractDetail; milestone: MilestoneResponse }) {
  const m = milestone
  const { user } = useSession()
  return (
    <SheetContent className="w-full gap-0 sm:max-w-md">
      <SheetHeader className="border-b p-5">
        <SheetTitle className="text-lg font-semibold">Deliverable</SheetTitle>
        <SheetDescription>
          {m.seq}. {m.title} · {contract.title}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {m.latestDeliverableId ? (
          <>
            {m.latestDeliverableName && (
              <>
                <div className="flex items-center gap-3 rounded-xl border p-3">
                  <span className="grid size-11 place-items-center rounded-lg bg-accent">
                    <FileText className="size-5 text-primary" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{m.latestDeliverableName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(m.latestDeliverableSizeBytes)} · uploaded {formatWhen(m.latestDeliverableUploadedAt)}
                    </p>
                  </div>
                </div>
                <Button asChild className="h-10 w-full">
                  <a href={api.deliverables.downloadUrl(m.latestDeliverableId)}>
                    <Download aria-hidden /> Download file
                  </a>
                </Button>
                <FileProof sha256={m.latestDeliverableSha256} technical={user?.role === 'ARBITRATOR'} />
              </>
            )}
            <DeliveryProof url={m.deliverableUrl} notes={m.submissionNotes} />
            <dl className="divide-y rounded-xl border text-sm">
              <div className="flex justify-between p-3">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="font-medium">{statusLabel(m.status)}</dd>
              </div>
              {m.reviewDeadline && m.status === 'SUBMITTED' && (
                <div className="flex justify-between p-3">
                  <dt className="flex items-center gap-1.5 text-muted-foreground">
                    <CalendarClock className="size-3.5" aria-hidden /> Auto-release
                  </dt>
                  <dd className="font-medium">{formatCountdown(m.reviewDeadline)}</dd>
                </div>
              )}
              <div className="flex justify-between p-3">
                <dt className="text-muted-foreground">Change requests used</dt>
                <dd className="font-medium">{m.revisionCount} of 2</dd>
              </div>
              {m.latestDeliverableName && (
                <div className="flex justify-between p-3">
                  <dt className="text-muted-foreground">File type</dt>
                  <dd className="font-medium">{fileKind(m.latestDeliverableName)}</dd>
                </div>
              )}
            </dl>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing has been uploaded for this milestone yet.</p>
        )}
      </div>
    </SheetContent>
  )
}

function DisputesSheet({ contract, milestone }: { contract: ContractDetail; milestone: MilestoneResponse }) {
  const [rows, setRows] = useState<MilestoneDisputeView[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.milestones
      .disputes(milestone.id)
      .then(setRows)
      .catch((err) => setError(errorText(err)))
  }, [milestone.id])

  return (
    <SheetContent className="w-full gap-0 sm:max-w-md">
      <SheetHeader className="border-b p-5">
        <SheetTitle className="font-serif text-2xl leading-tight font-normal">Case timeline</SheetTitle>
        <SheetDescription>
          {milestone.title} · {contract.title}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto p-5">
        {error && <InlineError message={error} />}
        {!rows && !error && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Loading…
          </div>
        )}
        {rows && rows.length === 0 && <p className="text-sm text-muted-foreground">No disputes on this milestone.</p>}
        <ol>
          {rows?.map((d, i) => (
            <li key={d.id} className="relative pb-7 pl-6 last:pb-0">
              {i < rows.length - 1 && <span className="absolute top-2 -bottom-2 left-[3px] w-px bg-foreground/15" aria-hidden />}
              <span className="absolute top-[5px] left-0 size-[7px] rounded-full bg-zinc-400 dark:bg-zinc-600" aria-hidden />
              <p className="text-xs text-muted-foreground tabular">{stampLine(d.openedAt)}</p>
              <p className="mt-1.5 text-sm font-medium">{d.openedByName} raised a dispute</p>
              <p className="mt-1 text-sm leading-relaxed text-pretty break-words">{d.reason}</p>
              {d.status === 'RESOLVED' && d.resolvedAt && (
                <div className="mt-4">
                  <p className="text-xs text-muted-foreground tabular">{stampLine(d.resolvedAt)}</p>
                  <p className="mt-1.5 text-sm font-medium">{d.resolution === 'RELEASE' ? `Released to ${contract.freelancerName}` : `Refunded to ${contract.clientName}`}</p>
                  <p className="text-[13px] text-muted-foreground">Decided by {d.resolvedByName ?? 'the arbitrator'}</p>
                  {d.notes && <p className="mt-1 text-sm leading-relaxed text-pretty break-words">{d.notes}</p>}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </SheetContent>
  )
}
