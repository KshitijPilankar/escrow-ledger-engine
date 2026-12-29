import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { api, isApiError, type PaymentOrder, type PaymentsConfig } from '@/lib/api'

/* Razorpay Checkout. The server decides whether it is on; the browser only opens it and reports back. */

interface CheckoutResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface CheckoutOptions {
  key: string
  order_id: string
  amount: number
  currency: string
  name: string
  description: string
  prefill: { name: string; email: string }
  handler: (response: CheckoutResponse) => void
  modal: { ondismiss: () => void }
}

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open: () => void }
  }
}

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'
let loading: Promise<void> | null = null

export function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.onload = () => resolve()
    script.onerror = () => {
      script.remove()
      loading = null // let the next click try again
      reject(new Error('Could not load the payment window. Check your connection and try again.'))
    }
    document.head.appendChild(script)
  })
  return loading
}

/** Null until the server has answered. */
export function usePaymentsConfig(): PaymentsConfig | null {
  const [config, setConfig] = useState<PaymentsConfig | null>(null)
  useEffect(() => {
    let live = true
    api.payments.config().then(
      (c) => live && setConfig(c),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])
  return config
}

/** How the demo and sign-in screens describe the money. */
export function demoMoneyNote(config: PaymentsConfig | null): string {
  if (config?.enabled) return config.testMode ? 'Razorpay test mode, no real money moves' : 'Payments by Razorpay'
  return config ? 'Payments are simulated' : 'No real money in this demo'
}

/** The receipt's footnote about where the money is. */
export function paymentsNote(config: PaymentsConfig | null): string {
  if (!config) return ''
  if (!config.enabled) return 'Payments are simulated'
  return config.testMode ? 'Razorpay test mode, no real money moves' : 'Paid through Razorpay'
}

/** Opens Checkout for an order. Call it with no dialog open: a modal dialog's focus trap would block it. */
export function openCheckout(args: {
  order: PaymentOrder
  milestoneTitle: string
  customer: { fullName: string; email: string }
  onSettled: () => void
  /** The server confirmed the money is in escrow. */
  onFunded?: () => void
}): void {
  const { order, milestoneTitle, customer, onSettled, onFunded } = args
  const Razorpay = window.Razorpay
  if (!Razorpay) return

  async function report(response: CheckoutResponse) {
    const id = toast.loading('Confirming your payment…')
    try {
      const { status } = await api.payments.verify(response)
      if (status === 'FUNDED') {
        toast.success('Funds locked in escrow', { id, description: milestoneTitle })
        onFunded?.()
      } else if (status === 'PENDING_CAPTURE')
        toast.info('Payment received', { id, description: 'The milestone updates once the bank confirms it.' })
      else toast.warning('Payment refunded', { id, description: 'This milestone could no longer be funded.' })
    } catch (err) {
      // The webhook locks the funds too, so a lost response here does not lose the money.
      toast.error('We couldn’t confirm the payment yet', {
        id,
        description: `${isApiError(err) ? err.message : ''} If you were charged, the milestone updates shortly. Don’t pay again.`.trim(),
      })
    } finally {
      onSettled()
    }
  }

  new Razorpay({
    key: order.keyId,
    order_id: order.orderId,
    amount: order.amountPaise,
    currency: order.currency,
    name: 'Milestone Escrow',
    description: milestoneTitle,
    prefill: { name: customer.fullName, email: customer.email },
    handler: (response) => void report(response),
    // A UPI payment can finish after the window is closed, so look again.
    modal: { ondismiss: onSettled },
  }).open()
}
