/*
 * Withdraw from the wallet to the UPI ID or bank account saved in Settings. Mounted only while open, so
 * each opening reads the balance afresh.
 */
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { api, formatInrShort, type PayoutWallet } from '@/lib/api'
import { paymentsNote, usePaymentsConfig } from '@/lib/razorpay'
import { CTA, PRESS } from '../workspace/press'
import { CONTROL, HINT } from '../settings/parts'

const LINK = 'rounded-sm font-medium text-indigo-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 dark:text-indigo-300'

export function WithdrawDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const note = paymentsNote(usePaymentsConfig())
  const [wallet, setWallet] = useState<PayoutWallet | null>(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // One key per intended amount: retrying after a lost response cannot pay twice.
  const key = useRef<{ paise: number; value: string } | null>(null)

  useEffect(() => {
    let alive = true
    api.payouts.wallet().then(
      (w) => alive && setWallet(w),
      (err) => alive && setError(err instanceof Error ? err.message : 'Could not load your wallet.'),
    )
    return () => {
      alive = false
    }
  }, [])

  const paise = Number(amount) * 100
  // Whole rupees only; any odd paise stay in the wallet.
  const most = wallet ? Math.floor(wallet.balancePaise / 100) : 0
  const short = !!wallet && most * 100 < wallet.thresholdPaise
  const problem = !wallet || !amount ? '' : paise > wallet.balancePaise ? `Your wallet holds ${formatInrShort(wallet.balancePaise)}.` : paise < wallet.thresholdPaise ? `The smallest withdrawal is ${formatInrShort(wallet.thresholdPaise)}.` : ''
  const destination = wallet?.destination

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy || !destination || !paise || problem) return
    if (key.current?.paise !== paise) key.current = { paise, value: crypto.randomUUID() }
    setBusy(true)
    setError('')
    try {
      const payout = await api.payouts.withdraw(paise, key.current.value)
      toast.success(`${formatInrShort(payout.amountPaise)} withdrawn`, {
        description: payout.referenceCode,
        duration: 6000,
        action: { label: 'Copy reference', onClick: () => void navigator.clipboard?.writeText(payout.referenceCode) },
      })
      onDone()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The withdrawal did not go through. Try again.')
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Withdraw funds</DialogTitle>
          <DialogDescription>{wallet ? `${formatInrShort(wallet.balancePaise)} available in your wallet.` : error ? 'Your wallet could not be read.' : 'Reading your wallet…'}</DialogDescription>
        </DialogHeader>

        {wallet && !destination && (
          <>
            <p className="text-sm text-pretty text-muted-foreground">Add a UPI ID or bank account to withdraw to.</p>
            <DialogFooter>
              <Button variant="outline" className="h-9" onClick={onClose}>
                Cancel
              </Button>
              <Button asChild className={cn(CTA, PRESS)}>
                <Link to="/settings?tab=payouts">Add payout details</Link>
              </Button>
            </DialogFooter>
          </>
        )}

        {wallet && destination && (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            <div>
              <label htmlFor="withdraw-amount" className="mb-1.5 block text-sm font-medium">
                Amount
              </label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">₹</span>
                  <Input
                    id="withdraw-amount"
                    autoFocus
                    inputMode="numeric"
                    autoComplete="off"
                    value={amount}
                    disabled={short}
                    aria-invalid={!!problem}
                    aria-describedby="withdraw-note"
                    onChange={(e) => {
                      setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))
                      setError('')
                    }}
                    className={cn(CONTROL, 'pl-8 tabular')}
                  />
                </div>
                <Button type="button" variant="outline" className="h-10 rounded-lg" disabled={short} onClick={() => setAmount(String(most))}>
                  Max
                </Button>
              </div>
              <p id="withdraw-note" className={cn(HINT, 'mt-1.5', problem && 'text-rose-700 dark:text-rose-300')}>
                {problem || (short ? `You need at least ${formatInrShort(wallet.thresholdPaise)} to withdraw.` : `Whole rupees, ${formatInrShort(wallet.thresholdPaise)} or more.`)}
              </p>
            </div>

            <div className="flex items-start justify-between gap-3 border-y py-3 text-sm">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">To</p>
                <p className="font-medium break-all">
                  {destination.method === 'UPI' ? 'UPI' : 'Bank'} · {destination.summary}
                </p>
              </div>
              <Link to="/settings?tab=payouts" className={cn(LINK, 'shrink-0 text-[13px]')}>
                Change
              </Link>
            </div>

            {note && <p className={HINT}>{note}.</p>}
            {error && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" className="h-9" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" className={cn(CTA, PRESS)} disabled={busy || !paise || !!problem}>
                {busy && <Loader2 className="animate-spin" aria-hidden />}
                {paise && !problem ? `Withdraw ${formatInrShort(paise)}` : 'Withdraw'}
              </Button>
            </DialogFooter>
          </form>
        )}

        {!wallet && error && (
          <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
