/*
 * The guided tour's script, one list per role. `targets` are `data-tour` values, tried in order: the first
 * one that is on screen gets the spotlight (the sidebar link on desktop, the page header on a phone, where
 * the sidebar is closed). A step with no target is a centred card.
 */
import type { UserRole } from '@/lib/api'

export interface TourStep {
  id: string
  /** Where the step happens. Without one it stays on the current page. */
  route?: string
  targets?: string[]
  title: string
  body: string
}

export interface TourContext {
  firstName: string
  /** Phone layout: no sidebar and no keyboard shortcut. */
  compact: boolean
  isMac: boolean
}

const overview = '/dashboard'

const STEPS: Partial<Record<UserRole, (c: TourContext) => TourStep[]>> = {
  CLIENT: ({ firstName, compact, isMac }) => [
    { id: 'welcome', route: overview, title: `Welcome, ${firstName}`, body: 'A one-minute look at how your money is locked, approved and released.' },
    { id: 'balances', route: overview, targets: ['balances'], title: 'Your money at a glance', body: '“Locked in escrow” is held for open milestones. “Released” has reached your freelancers.' },
    { id: 'new-contract', route: overview, targets: ['primary-action'], title: 'Start a contract', body: 'Name your freelancer and split the work into milestones, each with an amount.' },
    { id: 'contracts', route: '/contracts', targets: ['nav-contracts', 'page-header'], title: 'Fund and approve', body: 'Fund a milestone to lock the money, then approve the delivered work to release it.' },
    { id: 'payments', route: '/payments', targets: ['nav-payments', 'page-header'], title: 'Payments & Receipts', body: 'Every movement of money is listed here. Open one for a printable receipt.' },
    { id: 'inspector', route: '/inspector', targets: ['net-drift'], title: 'Check the books yourself', body: 'Net drift compares every debit with every credit. ₹0 means nothing is missing.' },
    {
      id: 'search',
      route: '/settings',
      targets: ['search'],
      title: 'Settings and search',
      body: compact
        ? 'Your preferences live in Settings. Tap search to jump to any contract or page.'
        : `Your preferences live in Settings. Press ${isMac ? '⌘K' : 'Ctrl+K'} to jump to any contract or page.`,
    },
  ],
  FREELANCER: ({ firstName }) => [
    { id: 'welcome', route: overview, title: `Welcome, ${firstName}`, body: 'A one-minute look at how you are guaranteed payment for the work you deliver.' },
    { id: 'balances', route: overview, targets: ['balances'], title: 'Money held for you', body: '“Secured in escrow” is already paid in by your client and waits on your delivery or their approval.' },
    { id: 'contracts', route: '/contracts', targets: ['nav-contracts', 'page-header'], title: 'Check funding, then deliver', body: 'Start once a milestone shows Funded, and upload your deliverable there when it is ready.' },
    { id: 'payments', route: '/payments', targets: ['nav-payments', 'page-header'], title: 'Payments & Receipts', body: 'See what has been paid out to you and open a printable receipt for it.' },
    { id: 'settings', route: '/settings?tab=payouts', targets: ['nav-settings', 'page-header'], title: 'Where you get paid', body: 'Add your UPI ID or bank account so released money has somewhere to go.' },
  ],
  ARBITRATOR: ({ firstName }) => [
    { id: 'welcome', route: overview, title: `Welcome, ${firstName}`, body: 'You decide what happens to the money when a milestone is disputed.' },
    { id: 'queue', route: overview, targets: ['primary-action'], title: 'Your decision queue', body: 'Opens the cases waiting for you. A number here is how many are open.' },
    { id: 'disputes', route: '/disputes', targets: ['nav-disputes', 'page-header'], title: 'Review and decide', body: 'Read the evidence, then release the money to the freelancer or refund the client.' },
    { id: 'contracts', route: '/contracts', targets: ['nav-contracts', 'page-header'], title: 'Contracts overview', body: 'See the contract and milestones behind any case.' },
  ],
}

export const hasTour = (role: UserRole) => role in STEPS

export const stepsFor = (role: UserRole, context: TourContext): TourStep[] => STEPS[role]?.(context) ?? []
