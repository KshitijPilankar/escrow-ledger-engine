import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { api, firstName, formatInr, formatInrShort, formatWhen, getCsrfToken, refreshSession, uuid, type ContractDetail, type MilestoneResponse, type SessionUser } from '@/lib/api'
import { DEV_ACCOUNTS } from '@/lib/dev'
import { canReclaimNow } from '@/lib/domain'
import { useWorkspace } from '@/lib/workspace'

/*
 * Demo tools: the two presenter controls that only work against the dev profile. Opened from Settings,
 * under Workspace & Session, and nowhere else. Nothing here is faked: both act on real milestones.
 */

interface Target {
  contract: ContractDetail
  m: MilestoneResponse
}

type Outcome = 'ok' | 'blocked' | 'error'

interface RaceResult {
  outcomes: Outcome[]
  paid: number
  ignored: number
  errors: number
  overpaidPaise: number
  milestoneTitle: string
}

const CLIENT = DEV_ACCOUNTS.find((a) => a.role === 'CLIENT')!
const ADMIN = DEV_ACCOUNTS.find((a) => a.role === 'ADMIN')!

async function rawLogin(email: string, password: string): Promise<string> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw new Error('The demo client account could not sign in.')
  const body = (await res.json()) as { csrfToken: string }
  return body.csrfToken
}

/** Ten approvals, ten distinct idempotency keys, fired together. Bypasses the client's de-duplication on purpose. */
async function fireTen(milestoneId: number, csrf: string): Promise<Outcome[]> {
  const shots = Array.from({ length: 10 }, () =>
    fetch(`/api/milestones/${milestoneId}/approve`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': csrf, 'Idempotency-Key': uuid() },
      body: '{}',
    })
      .then((r): Outcome => (r.ok ? 'ok' : r.status === 409 || r.status === 422 ? 'blocked' : 'error'))
      .catch((): Outcome => 'error'),
  )
  return Promise.all(shots)
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">{children}</p>
}

function Figure({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'good' | 'bad' }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-medium tabular', tone === 'good' && 'text-emerald-700', tone === 'bad' && 'text-rose-700')}>{value}</p>
    </div>
  )
}

/* ================================================================ ten approvals at once */

function TenApprovals({ user }: { user: SessionUser }) {
  const { data, refresh } = useWorkspace()
  const [running, setRunning] = useState(false)
  const [result, setResult] = useState<RaceResult | null>(null)
  const [error, setError] = useState('')
  const asAdmin = user.role === 'ADMIN' && user.email === ADMIN.email
  const allowed = asAdmin || user.role === 'CLIENT'

  // Only the client may approve. The demo admin borrows the demo client's session, so it needs that client's work.
  const target = useMemo<Target | undefined>(
    () =>
      (data?.contracts ?? [])
        .filter((c) => (asAdmin ? c.clientName === CLIENT.name : c.clientId === user.id))
        .flatMap((contract) => contract.milestones.filter((m) => m.status === 'SUBMITTED').map((m) => ({ contract, m })))[0],
    [data, asAdmin, user.id],
  )

  async function run() {
    if (!target) return
    setRunning(true)
    setError('')
    setResult(null)
    try {
      let outcomes: Outcome[]
      if (asAdmin) {
        const clientCsrf = await rawLogin(CLIENT.email, CLIENT.password)
        try {
          outcomes = await fireTen(target.m.id, clientCsrf)
        } finally {
          // Always hand the session back to the admin, even if the run itself failed.
          await rawLogin(ADMIN.email, ADMIN.password)
        }
      } else {
        outcomes = await fireTen(target.m.id, getCsrfToken())
      }
      // Pick up the fresh CSRF token (admin path), then read what was really paid from the ledger.
      await refreshSession()
      const ledger = await api.inspector.ledger()
      const released = ledger.filter((r) => r.milestoneId === target.m.id && r.type === 'RELEASE').reduce((s, r) => s + r.amountPaise, 0)
      setResult({
        outcomes,
        paid: outcomes.filter((o) => o === 'ok').length,
        ignored: outcomes.filter((o) => o === 'blocked').length,
        errors: outcomes.filter((o) => o === 'error').length,
        overpaidPaise: released - target.m.amountPaise,
        milestoneTitle: target.m.title,
      })
      void refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The demo could not run.')
      void refreshSession().catch(() => undefined)
    } finally {
      setRunning(false)
    }
  }

  return (
    <section aria-labelledby="demo-race-title">
      <h3 id="demo-race-title" className="text-base font-medium">
        Approve one milestone ten times at once
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">Sends ten approvals at the same instant. Only one should pay out.</p>

      {!allowed ? (
        <Note>Sign in as the demo client or the demo admin to use this.</Note>
      ) : target ? (
        <div className="mt-3 rounded-xl border p-3.5">
          <p className="text-sm font-medium break-words">{target.m.title}</p>
          <p className="text-xs break-words text-muted-foreground">
            {target.contract.title} · {formatInr(target.m.amountPaise)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            This releases the money to {target.contract.freelancerName}.{asAdmin && ` It runs as ${target.contract.clientName}, because only the client can approve, then signs you back in.`}
          </p>
          <Button onClick={() => void run()} disabled={running} className="mt-3 h-9">
            {running && <Loader2 className="animate-spin" aria-hidden />} Send 10 approvals
          </Button>
        </div>
      ) : (
        !result && <Note>{asAdmin ? `Nothing to approve yet. ${firstName(CLIENT.name)} needs a milestone with delivered work.` : 'Nothing to approve yet. You need a milestone with delivered work.'}</Note>
      )}

      <AnimatePresence initial={false}>
        {(result || error) && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" role="status">
            {error ? (
              <p role="alert" className="mt-3 flex gap-2 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
              </p>
            ) : result ? (
              <div className="mt-3 rounded-xl bg-muted/60 p-4">
                <div className="flex flex-wrap gap-1.5" aria-hidden>
                  {result.outcomes.map((o, i) => (
                    <motion.span
                      key={i}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: i * 0.04, duration: 0.2 }}
                      className={cn(
                        'grid size-7 place-items-center rounded-lg',
                        o === 'ok' ? 'bg-emerald-500 text-white' : o === 'blocked' ? 'bg-card text-muted-foreground ring-1 ring-border' : 'bg-rose-100 text-rose-700',
                      )}
                    >
                      {o === 'ok' ? <CheckCircle2 className="size-4" /> : o === 'blocked' ? <ShieldCheck className="size-4" /> : <AlertTriangle className="size-4" />}
                    </motion.span>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
                  <Figure label="Paid" value={result.paid} tone={result.paid === 1 ? 'good' : 'bad'} />
                  <Figure label="Ignored" value={result.ignored} />
                  {result.errors > 0 && <Figure label="Failed" value={result.errors} tone="bad" />}
                  <Figure label="Paid twice" value={formatInr(result.overpaidPaise)} tone={result.overpaidPaise === 0 ? 'good' : 'bad'} />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  “{result.milestoneTitle}” was paid {result.paid === 1 ? 'exactly once' : `${result.paid} times`}.
                </p>
              </div>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/* ================================================================ move a deadline forward */

function MoveDeadline({ user }: { user: SessionUser }) {
  const { data, refresh } = useWorkspace()
  const [picked, setPicked] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const allowed = user.role === 'ADMIN'

  const targets = useMemo<Target[]>(
    () =>
      (data?.contracts ?? []).flatMap((contract) =>
        // Funded work that is already reclaimable has no deadline left to move.
        contract.milestones.filter((m) => m.status === 'SUBMITTED' || (m.status === 'FUNDED' && !canReclaimNow(m))).map((m) => ({ contract, m })),
      ),
    [data],
  )
  const target = targets.find((t) => String(t.m.id) === picked)

  async function move() {
    if (!target) return
    const review = target.m.status === 'SUBMITTED'
    setBusy(true)
    setError('')
    try {
      await api.dev.expire(target.m.id, review ? 'REVIEW' : 'DUE')
      toast.success(review ? 'Review window closed' : 'Due date moved back', {
        description: review ? `${formatInrShort(target.m.amountPaise)} was released automatically.` : `${firstName(target.contract.clientName)} can now reclaim the money.`,
      })
      setPicked('')
      void refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The deadline could not be moved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="demo-deadline-title" className="border-t pt-5">
      <h3 id="demo-deadline-title" className="text-base font-medium">
        Move a deadline forward
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">Shows what happens when a review window or a due date runs out, without waiting for it.</p>

      {!allowed ? (
        <Note>Sign in as the demo admin to use this.</Note>
      ) : targets.length === 0 ? (
        <Note>No milestone has a deadline to move. Lock the money for one, or deliver work on it, then come back.</Note>
      ) : (
        <>
          <RadioGroup value={picked} onValueChange={setPicked} className="mt-3 grid-cols-[minmax(0,1fr)] gap-2" aria-label="Milestone">
            {targets.map(({ contract, m }) => (
              <RadioCard key={m.id} value={String(m.id)} className="p-3">
                <span className="block text-sm font-medium break-words">{m.title}</span>
                <span className="block text-xs break-words text-muted-foreground">
                  {contract.title} · {m.status === 'SUBMITTED' ? `review ends ${formatWhen(m.reviewDeadline)}` : `due ${formatWhen(m.dueAt)}`}
                </span>
              </RadioCard>
            ))}
          </RadioGroup>
          {target && (
            <p className="mt-3 text-sm text-muted-foreground">
              {target.m.status === 'SUBMITTED'
                ? `The review window ends now. ${formatInr(target.m.amountPaise)} is released to ${target.contract.freelancerName}, as if ${firstName(target.contract.clientName)} never replied. This can’t be undone.`
                : `The due date moves back past the 48-hour grace period, so ${firstName(target.contract.clientName)} can reclaim the money straight away.`}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-3 flex gap-2 text-sm text-destructive">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {error}
            </p>
          )}
          <Button variant="outline" onClick={() => void move()} disabled={busy || !target} className="mt-3 h-9">
            {busy && <Loader2 className="animate-spin" aria-hidden />} Move deadline
          </Button>
        </>
      )}
    </section>
  )
}

export function DemoToolsDialog({ user, open, onOpenChange }: { user: SessionUser; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 p-5 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Demo tools</DialogTitle>
          <DialogDescription>Two shortcuts for showing the product. They act on the demo data, so the results are permanent.</DialogDescription>
        </DialogHeader>
        <TenApprovals user={user} />
        <MoveDeadline user={user} />
      </DialogContent>
    </Dialog>
  )
}
