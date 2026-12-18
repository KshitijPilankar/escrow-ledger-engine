import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertCircle,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileText,
  FileUp,
  Fingerprint,
  Loader2,
  MessageCircle,
  Printer,
  Scale,
  Undo2,
  Upload,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { BrandMark } from '@/components/brand'
import { StatusPill } from '@/components/status-pill'
import { SuccessRing } from '@/components/success-ring'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Textarea } from '@/components/ui/textarea'
import {
  api,
  firstName,
  formatCountdown,
  formatInr,
  formatInrShort,
  formatWhen,
  formatWhenFull,
  isApiError,
  newIdempotencyKey,
  parseInrToPaise,
  type ContractDetail,
  type DisputeResolution,
  type MilestoneDisputeView,
  type MilestoneResponse,
} from '@/lib/api'
import { formatBytes, receiptReference } from '@/lib/domain'
import { useWorkspace } from '@/lib/workspace'

/* ================================================================ request types */

export interface ConfirmSpec {
  title: string
  description: ReactNode
  amountPaise?: number
  confirmLabel: string
  tone?: 'primary' | 'destructive' | 'success'
  /** Receives the idempotency key for this intent (reused on a retryable failure). */
  run: (key: string) => Promise<unknown>
  successTitle: string
  successBody?: string
  /** Show the animated check-ring before closing (approve & release). */
  celebrate?: boolean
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
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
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

  const open = useCallback((next: ActionRequest) => {
    window.clearTimeout(clearTimer.current)
    setReq(next)
    setInstance((n) => n + 1)
    setIsOpen(true)
  }, [])

  const close = useCallback(() => {
    setIsOpen(false)
    // Let the exit animation play before unmounting the content.
    clearTimer.current = window.setTimeout(() => setReq(null), 220)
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

/* ================================================================ confirm (every money action) */

function ConfirmDialog({ spec, onClose }: { spec: ConfirmSpec; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function confirm() {
    setBusy(true)
    setError('')
    try {
      await spec.run(intent.current())
      void refresh()
      if (spec.celebrate) {
        setDone(true)
        window.setTimeout(onClose, 1700)
      } else {
        toast.success(spec.successTitle, { description: spec.successBody })
        onClose()
      }
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
      if (isApiError(err) && err.code === 'INVALID_TRANSITION') void refresh()
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-4 text-center" role="status">
        <DialogTitle className="sr-only">{spec.successTitle}</DialogTitle>
        <SuccessRing />
        <p className="mt-4 font-heading text-lg font-medium">{spec.successTitle}</p>
        {spec.successBody && <p className="mt-1 text-sm text-muted-foreground">{spec.successBody}</p>}
        {spec.amountPaise !== undefined && <p className="mt-3 font-heading text-2xl font-medium text-emerald-700 tabular">{formatInr(spec.amountPaise)}</p>}
      </motion.div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">{spec.title}</DialogTitle>
        <DialogDescription className="leading-relaxed">{spec.description}</DialogDescription>
      </DialogHeader>
      {spec.amountPaise !== undefined && (
        <div className="rounded-xl border bg-muted/50 px-4 py-3">
          <p className="text-xs font-medium text-muted-foreground">Amount</p>
          <p className="font-heading text-2xl font-medium tabular">{formatInr(spec.amountPaise)}</p>
        </div>
      )}
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-9">
          Not now
        </Button>
        <Button
          onClick={confirm}
          disabled={busy}
          variant={spec.tone === 'destructive' ? 'destructive' : 'default'}
          className={cn('h-9', spec.tone === 'success' && 'bg-emerald-600 text-white hover:bg-emerald-600/90')}
        >
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {error && !busy ? 'Try again' : spec.confirmLabel}
        </Button>
      </DialogFooter>
    </>
  )
}

/* ================================================================ create contract */

function CreateContractDialog({ onClose }: { onClose: () => void }) {
  const { refresh } = useWorkspace()
  const [title, setTitle] = useState('')
  const [email, setEmail] = useState('')
  const [hours, setHours] = useState('72')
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
          <Input id="cc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="priya@example.com" className="h-10" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cc-hours">Review window</Label>
          <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-labelledby="cc-hours">
            {['24', '48', '72', '120'].map((h) => (
              <button
                type="button"
                key={h}
                role="radio"
                aria-checked={hours === h}
                onClick={() => setHours(h)}
                className={cn(
                  'h-9 rounded-lg border text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  hours === h ? 'border-primary bg-accent text-primary' : 'hover:border-primary/40',
                )}
              >
                {h} h
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">How long you get to review each delivery before it releases on its own.</p>
        </div>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
        <Button type="button" variant="outline" onClick={onClose} className="h-9">
          Cancel
        </Button>
        <Button type="submit" disabled={busy} className="h-9">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Create contract
        </Button>
      </DialogFooter>
    </form>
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
    if (!paise || paise <= 0) return setError('Enter an amount greater than ₹0.00, like 15,000.')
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
      toast.success('Milestone added', { description: `${formatInr(paise)} · lock it when you’re ready.` })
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
            <p className="text-xs text-muted-foreground tabular">{paise ? formatInr(paise) : 'Up to 2 decimals'}</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="am-due">Due</Label>
            <Input id="am-due" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} className="h-10" />
            <p className="text-xs text-muted-foreground">{formatWhen(new Date(due))}</p>
          </div>
        </div>
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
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

async function sha256Hex(file: File): Promise<string | null> {
  if (!crypto?.subtle) return null
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function UploadDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [file, setFile] = useState<File | null>(null)
  const [hash, setHash] = useState<string | null>(null)
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function choose(f: File | null | undefined) {
    setError('')
    setHash(null)
    if (!f) return
    if (f.size === 0) return setError('That file is empty. Choose the finished file.')
    if (f.size > MAX_BYTES) return setError('That file is over 10 MB. Choose a smaller one or compress it.')
    setFile(f)
    void sha256Hex(f).then(setHash).catch(() => setHash(null))
  }

  async function submit() {
    if (!file) return setError('Choose the file you want to deliver.')
    setBusy(true)
    setError('')
    try {
      const d = await api.milestones.uploadDeliverable(milestone.id, file, intent.current())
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
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Upload your deliverable</DialogTitle>
        <DialogDescription>
          For “{milestone.title}”. {firstName(contract.clientName)} gets {contract.reviewWindowHours} hours to review. If they don’t respond, {formatInrShort(milestone.amountPaise)} releases to you
          automatically.
        </DialogDescription>
      </DialogHeader>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          choose(e.dataTransfer.files?.[0])
        }}
        className={cn('rounded-xl border-2 border-dashed p-5 text-center transition-colors', drag ? 'border-primary bg-accent/60' : 'border-border bg-muted/40')}
      >
        <input ref={inputRef} type="file" className="sr-only" id="up-file" onChange={(e) => choose(e.target.files?.[0])} />
        {file ? (
          <div className="flex items-center gap-3 text-left">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-card ring-1 ring-border">
              <FileText className="size-5 text-primary" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
              {hash && (
                <p className="mt-1 flex items-center gap-1 font-mono text-[10.5px] break-all text-muted-foreground">
                  <Fingerprint className="size-3 shrink-0" aria-hidden /> {hash.slice(0, 24)}…
                </p>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => inputRef.current?.click()}>
              Change
            </Button>
          </div>
        ) : (
          <label htmlFor="up-file" className="flex cursor-pointer flex-col items-center gap-2">
            <span className="grid size-11 place-items-center rounded-full bg-card ring-1 ring-border">
              <FileUp className="size-5 text-primary" aria-hidden />
            </span>
            <span className="text-sm font-semibold">Drop a file here or choose one</span>
            <span className="text-xs text-muted-foreground">Any file type, up to 10 MB</span>
          </label>
        )}
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-9">
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy || !file} className="h-9">
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Upload aria-hidden />} Submit for review
        </Button>
      </DialogFooter>
    </>
  )
}

/* ================================================================ open dispute */

function DisputeDialog({ contract, milestone, onClose }: { contract: ContractDetail; milestone: MilestoneResponse; onClose: () => void }) {
  const { refresh } = useWorkspace()
  const intent = useIntentKey()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (reason.trim().length < 10) return setError('Explain what went wrong in a sentence or two, so the arbitrator can decide fairly.')
    setBusy(true)
    setError('')
    try {
      await api.milestones.openDispute(milestone.id, reason.trim(), intent.current())
      toast.success('Dispute opened', { description: 'An arbitrator will review it. The money stays locked until then.' })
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
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
          <Scale className="size-5 text-amber-600" aria-hidden /> Open a dispute
        </DialogTitle>
        <DialogDescription>
          {formatInr(milestone.amountPaise)} for “{milestone.title}” stays locked while a neutral arbitrator reviews {contract.clientName} and {contract.freelancerName}’s case. Their decision is final.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <Label htmlFor="dp-reason">What went wrong?</Label>
        <Textarea id="dp-reason" rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="The delivered files don’t match the brief we agreed on: …" autoFocus />
      </div>
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-9">
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy} className="h-9 bg-amber-500 text-amber-950 hover:bg-amber-400">
          {busy && <Loader2 className="animate-spin" aria-hidden />} Open dispute
        </Button>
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
  const [resolution, setResolution] = useState<DisputeResolution>('RELEASE')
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

  async function submit() {
    if (!dispute) return
    setBusy(true)
    setError('')
    try {
      await api.disputes.resolve(dispute.id, resolution, notes.trim() || undefined, intent.current())
      void refresh()
      setDone(true)
      window.setTimeout(onClose, 1600)
    } catch (err) {
      intent.settle(err)
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const payee = resolution === 'RELEASE' ? contract.freelancerName : contract.clientName

  if (done) {
    return (
      <div className="flex flex-col items-center py-4 text-center" role="status">
        <DialogTitle className="sr-only">Dispute decided</DialogTitle>
        <SuccessRing />
        <p className="mt-4 font-heading text-lg font-medium">Decision recorded</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatInr(milestone.amountPaise)} {resolution === 'RELEASE' ? 'released' : 'refunded'} to {payee}.
        </p>
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold">Decide this dispute</DialogTitle>
        <DialogDescription>
          “{milestone.title}” in “{contract.title}” · {formatInr(milestone.amountPaise)}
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
            {dispute.latestDeliverableId && (
              <a href={api.deliverables.downloadUrl(dispute.latestDeliverableId)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                <Download className="size-3.5" aria-hidden /> {dispute.latestDeliverableName} ({formatBytes(dispute.latestDeliverableSizeBytes)})
              </a>
            )}
          </div>
          <RadioGroup value={resolution} onValueChange={(v) => setResolution(v as DisputeResolution)} className="grid-cols-2">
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
            <Textarea id="rs-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="The delivered files meet the brief because…" />
          </div>
        </>
      )}
      <InlineError message={error} />
      <DialogFooter className="-mx-5 -mb-5 p-4">
        <Button variant="outline" onClick={onClose} disabled={busy} className="h-9">
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy || !dispute} className="h-9">
          {busy && <Loader2 className="animate-spin" aria-hidden />}
          {resolution === 'RELEASE' ? 'Release' : 'Refund'} {formatInrShort(milestone.amountPaise)}
        </Button>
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
    live.length ? `Total: ${formatInr(total)} across ${live.length} milestone${live.length === 1 ? '' : 's'}` : `Milestones: to be added`,
    ...live.map((m) => `  ${m.seq}. ${m.title} · ${formatInr(m.amountPaise)} · due ${formatWhen(m.dueAt)}`),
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
      toast.error('Your browser blocked copying. Select the text and copy it by hand.')
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
          <MessageCircle className="size-5 text-emerald-600" aria-hidden /> Share a WhatsApp invite
        </DialogTitle>
        <DialogDescription>A plain summary of the deal. Nothing private, no amounts you haven’t agreed.</DialogDescription>
      </DialogHeader>
      <div className="relative rounded-2xl bg-[#e7f6e9] p-3 dark:bg-[#0f1d16]">
        <pre className="max-h-72 overflow-auto rounded-xl rounded-tl-sm bg-card p-3.5 font-sans text-[13px] leading-relaxed whitespace-pre-wrap shadow-sm">{text}</pre>
      </div>
      <DialogFooter className="-mx-5 -mb-5 p-4">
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
  const { data } = useWorkspace()
  const released = milestone.status === 'RELEASED'
  const tx = data?.ledger?.find((r) => r.milestoneId === milestone.id && r.type === (released ? 'RELEASE' : 'REFUND')) ?? null
  const fund = data?.ledger?.find((r) => r.milestoneId === milestone.id && r.type === 'FUND') ?? null
  const reference = receiptReference([contract.title, milestone.seq, milestone.title, milestone.createdAt, milestone.amountPaise])
  const payee = released ? contract.freelancerName : contract.clientName
  const [generated] = useState(() => new Date())

  const row = (label: string, value: ReactNode, mono = false) => (
    <div className="grid grid-cols-[150px_1fr] gap-3 border-b border-dashed py-2.5 text-sm last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('font-medium', mono && 'font-mono text-xs break-all')}>{value}</dd>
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
            <p className="font-mono text-xs font-semibold">{reference}</p>
            <span
              className={cn(
                'mt-1.5 inline-block -rotate-3 rounded-md border-2 px-2 py-0.5 text-xs font-medium tracking-widest uppercase',
                released ? 'border-emerald-600 text-emerald-700' : 'border-rose-600 text-rose-700',
              )}
            >
              {released ? 'Released' : 'Refunded'}
            </span>
          </div>
        </div>
        <div className="px-6 py-4">
          <p className="text-xs font-medium text-muted-foreground">{released ? 'Paid to freelancer' : 'Refunded to client'}</p>
          <p className="font-heading text-3xl font-medium tabular">{formatInr(milestone.amountPaise)}</p>
          <dl className="mt-3">
            {row('Contract', contract.title)}
            {row('Milestone', `${milestone.seq}. ${milestone.title}`)}
            {row('Client', contract.clientName)}
            {row('Freelancer', contract.freelancerName)}
            {row('Paid to', `${payee}’s wallet`)}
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
            {row('Deliverable', milestone.latestDeliverableName ? `${milestone.latestDeliverableName} (${formatBytes(milestone.latestDeliverableSizeBytes)})` : 'None uploaded')}
            {row('SHA-256', milestone.latestDeliverableSha256 ?? '—', true)}
            {row('Ledger', `Debit Escrow −${formatInr(milestone.amountPaise)} · Credit ${released ? 'Freelancer' : 'Client'} wallet +${formatInr(milestone.amountPaise)} · Σ ₹0.00`)}
          </dl>
        </div>
        <div className="border-t bg-slate-50 px-6 py-3 text-[11px] text-muted-foreground">
          Simulated payment gateway · Amounts in INR · Generated {formatWhenFull(generated)}
        </div>
      </div>
      <DialogFooter className="no-print -mx-5 -mb-5 p-4">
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
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                <Fingerprint className="size-3.5" aria-hidden /> SHA-256 fingerprint
              </p>
              <p className="mt-1.5 rounded-lg bg-muted p-2.5 font-mono text-[11px] leading-relaxed break-all">{m.latestDeliverableSha256}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">If even one byte of the file changes, this fingerprint changes. It proves what was delivered.</p>
            </div>
            <dl className="divide-y rounded-xl border text-sm">
              <div className="flex justify-between p-3">
                <dt className="text-muted-foreground">Status</dt>
                <dd>
                  <StatusPill status={m.status} />
                </dd>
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
              <div className="flex justify-between p-3">
                <dt className="text-muted-foreground">File type</dt>
                <dd className="font-medium">{m.latestDeliverableContentType || 'Unknown'}</dd>
              </div>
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
        <SheetTitle className="text-lg font-semibold">Dispute history</SheetTitle>
        <SheetDescription>
          {milestone.seq}. {milestone.title} · {contract.title}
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
        <ol className="relative space-y-6 border-l pl-5">
          {rows?.map((d) => (
            <li key={d.id} className="relative">
              <span className={cn('absolute top-1 -left-[27px] grid size-4 place-items-center rounded-full ring-4 ring-card', d.status === 'OPEN' ? 'bg-amber-400' : 'bg-emerald-500')} aria-hidden />
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill status={d.status} />
                <span className="text-xs text-muted-foreground" title={formatWhenFull(d.openedAt)}>
                  Opened by {d.openedByName} · {formatWhen(d.openedAt)}
                </span>
              </div>
              <p className="mt-2 rounded-lg bg-muted/60 p-3 text-sm leading-relaxed">{d.reason}</p>
              {d.status === 'RESOLVED' && (
                <div className="mt-3 rounded-lg border p-3 text-sm">
                  <p className="flex items-center gap-1.5 font-semibold">
                    {d.resolution === 'RELEASE' ? <Check className="size-4 text-emerald-600" aria-hidden /> : <Undo2 className="size-4 text-rose-600" aria-hidden />}
                    {d.resolution === 'RELEASE' ? `Released to ${contract.freelancerName}` : `Refunded to ${contract.clientName}`}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground" title={formatWhenFull(d.resolvedAt)}>
                    Decided by {d.resolvedByName ?? 'the arbitrator'} · {formatWhen(d.resolvedAt)}
                  </p>
                  {d.notes && <p className="mt-2 leading-relaxed">{d.notes}</p>}
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </SheetContent>
  )
}
