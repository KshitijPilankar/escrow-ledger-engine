/*
 * Payments data: ledger and wallet entries reduced to one row shape, plus the CSV export.
 */
import { toast } from 'sonner'
import { formatInrShort, type ContractDetail, type LedgerViewRow, type LedgerTxType, type MilestoneResponse, type WalletEntryRow } from '@/lib/api'
import { ACCOUNT_TYPE_LABEL, receiptReference, TX_LABEL } from '@/lib/domain'

export type Source = 'ledger' | 'wallet'

/** One movement of money, whichever source it came from. */
export interface TxRow {
  id: string
  type: LedgerTxType
  /** Null for a withdrawal, which belongs to no milestone. */
  milestoneId: number | null
  milestone: string
  contract: string
  /** Signed for wallet entries (− left the wallet); unsigned for ledger rows. */
  amountPaise: number
  signed: boolean
  from: string
  to: string
  createdAt: string
  /** Identifies the milestone, so its lock and release share one. Null if the milestone is not loaded. */
  reference: string | null
}

export const STATUS: Record<LedgerTxType, { word: string; tone: string }> = {
  FUND: { word: 'Locked', tone: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-400/12 dark:text-indigo-300' },
  RELEASE: { word: 'Released', tone: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-400/12 dark:text-emerald-300' },
  REFUND: { word: 'Refunded', tone: 'bg-rose-50 text-rose-700 dark:bg-rose-400/12 dark:text-rose-300' },
  PAYOUT: { word: 'Withdrawn', tone: 'bg-amber-50 text-amber-800 dark:bg-amber-400/12 dark:text-amber-300' },
}

const stampDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
const stampClock = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })

/** "22 Dec 2026" and "9:01 PM", in the viewer's zone. */
export function stamp(at: string | Date): { day: string; time: string } {
  const d = new Date(at)
  return { day: stampDay.format(d), time: stampClock.format(d).replace(/[\u00a0\u202f]/g, ' ').toUpperCase() }
}

export const stampLine = (at: string | Date) => `${stamp(at).day} · ${stamp(at).time}`

export function amountText(r: TxRow): string {
  if (!r.signed) return formatInrShort(r.amountPaise)
  return `${r.amountPaise < 0 ? '−' : '+'}${formatInrShort(Math.abs(r.amountPaise))}`
}

export function milestoneIndex(contracts: ContractDetail[]) {
  const index = new Map<number, { contract: ContractDetail; milestone: MilestoneResponse }>()
  for (const contract of contracts) for (const milestone of contract.milestones) index.set(milestone.id, { contract, milestone })
  return index
}

// The same inputs as the receipt opened from Contracts, so a milestone has one reference everywhere.
function referenceOf(hit: { contract: ContractDetail; milestone: MilestoneResponse } | undefined): string | null {
  if (!hit) return null
  const { contract, milestone } = hit
  return receiptReference([contract.title, milestone.seq, milestone.title, milestone.createdAt, milestone.amountPaise])
}

export function ledgerRows(ledger: LedgerViewRow[], contracts: ContractDetail[]): TxRow[] {
  const index = milestoneIndex(contracts)
  return [...ledger]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.transactionId - a.transactionId)
    .map((r) => ({
      id: `l-${r.transactionId}`,
      type: r.type,
      milestoneId: r.milestoneId,
      milestone: r.milestoneTitle,
      contract: r.type === 'PAYOUT' ? (r.payoutDestination ?? 'Member wallet') : (contracts.find((c) => c.id === r.contractId)?.title ?? `Contract ${r.contractId}`),
      amountPaise: r.amountPaise,
      signed: false,
      from: ACCOUNT_TYPE_LABEL[r.debitAccountType],
      to: ACCOUNT_TYPE_LABEL[r.creditAccountType],
      createdAt: r.createdAt,
      reference: r.type === 'PAYOUT' ? r.payoutReference : referenceOf(index.get(r.milestoneId ?? -1)),
    }))
}

export function walletRows(entries: WalletEntryRow[], contracts: ContractDetail[]): TxRow[] {
  const index = milestoneIndex(contracts)
  return entries.map((e) => ({
    id: `w-${e.transactionId}-${e.milestoneId}`,
    type: e.transactionType,
    milestoneId: e.milestoneId,
    milestone: e.milestoneTitle,
    contract: e.transactionType === 'PAYOUT' ? (e.payoutDestination ?? '') : (index.get(e.milestoneId ?? -1)?.contract.title ?? ''),
    amountPaise: e.amountPaise,
    signed: true,
    from: e.amountPaise < 0 ? 'Wallet' : 'Escrow',
    to: e.transactionType === 'PAYOUT' ? 'Payout' : e.amountPaise < 0 ? 'Escrow' : 'Wallet',
    createdAt: e.createdAt,
    reference: e.transactionType === 'PAYOUT' ? e.payoutReference : referenceOf(index.get(e.milestoneId ?? -1)),
  }))
}

function csvEscape(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** Local time as "2026-12-13 18:05": readable, and spreadsheets still sort it as a date. */
function csvDate(iso: string): string {
  const d = new Date(iso)
  return `${isoDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Plain number for spreadsheets; paise only when there are some. */
const csvAmount = (paise: number) => (paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2))

export function downloadCsv(rows: TxRow[], source: Source) {
  const header = ['Date', 'Type', 'Milestone', 'Contract', 'From', 'To', 'Amount (INR)']
  const lines = rows.map((r) => [csvDate(r.createdAt), TX_LABEL[r.type], r.milestone, r.contract, r.from, r.to, csvAmount(r.amountPaise)].map(csvEscape).join(','))
  // BOM so spreadsheet apps read ₹ and names as UTF-8.
  const blob = new Blob(['\uFEFF' + [header.join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `milestone-escrow-${source}-${isoDay(new Date())}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast.success('CSV downloaded', { description: `${rows.length} transaction${rows.length === 1 ? '' : 's'}` })
}
