/*
 * Ledger Inspector data: each ledger transaction as a journal entry (one debit leg, one credit leg),
 * with accounts named for people, plus the CSV export.
 */
import { toast } from 'sonner'
import { nameBook, type AccountRow, type AccountType, type ContractDetail, type LedgerViewRow, type SessionUser } from '@/lib/api'
import { TX_LABEL } from '@/lib/domain'
import { ledgerRows, STATUS, type TxRow } from '../payments/model'

export interface Entry extends Omit<TxRow, 'from' | 'to'> {
  contractId: number | null
  debitId: number
  creditId: number
  debit: string
  credit: string
  actor: string
}

export function accountName(a: Pick<AccountRow, 'type' | 'userId' | 'milestoneId'>, me: SessionUser): string {
  if (a.type === 'EXTERNAL') return 'Payment gateway'
  if (a.type === 'SETTLEMENT') return 'Payout settlement'
  if (a.type === 'ESCROW') return `Escrow · ${nameBook.milestone(a.milestoneId ?? -1) || 'a milestone'}`
  if (a.userId === me.id) return 'Your wallet'
  return `${nameBook.person(a.userId)}’s wallet`
}

/** Ledger rows carry account ids and types; name them from the accounts list, else from the contract. */
function legName(row: LedgerViewRow, side: 'debit' | 'credit', accounts: Map<number, AccountRow>, me: SessionUser): string {
  const id = side === 'debit' ? row.debitAccountId : row.creditAccountId
  const type: AccountType = side === 'debit' ? row.debitAccountType : row.creditAccountType
  const known = accounts.get(id)
  if (known) return accountName(known, me)
  if (type === 'EXTERNAL') return 'Payment gateway'
  if (type === 'SETTLEMENT') return 'Payout settlement'
  if (type === 'ESCROW') return `Escrow · ${row.milestoneTitle}`
  const c = nameBook.contractRecord(row.contractId ?? -1)
  // Only the owner of a wallet can withdraw from it, so a payout's actor is the owner.
  const ownerId = row.type === 'PAYOUT' ? (row.actorId ?? undefined) : row.type === 'RELEASE' ? c?.freelancerId : c?.clientId
  if (ownerId === me.id) return 'Your wallet'
  return ownerId !== undefined ? `${nameBook.person(ownerId)}’s wallet` : 'A member’s wallet'
}

/** A leg's name where the milestone is already shown beside it. */
export const legLabel = (account: string) => (account.startsWith('Escrow · ') ? 'Milestone escrow' : account)

// Exported names drop a leading "6. " so they match the titles people know.
export const unnumbered = (name: string) => name.replace(/^(Escrow · )?\d+\.\s*(?!\d)/, '$1')

/** Newest first. The reference is the one printed on the milestone's receipt. */
export function ledgerEntries(ledger: LedgerViewRow[], accounts: AccountRow[], contracts: ContractDetail[], me: SessionUser): Entry[] {
  const byAccount = new Map(accounts.map((a) => [a.id, a]))
  const raw = new Map(ledger.map((r) => [`l-${r.transactionId}`, r]))
  return ledgerRows(ledger, contracts).map(({ from: _from, to: _to, ...row }) => {
    const r = raw.get(row.id)!
    return {
      ...row,
      contract: r.type === 'PAYOUT' ? row.contract : (contracts.find((c) => c.id === r.contractId)?.title ?? (nameBook.contract(r.contractId ?? -1) || 'A contract')),
      contractId: r.contractId,
      debitId: r.debitAccountId,
      creditId: r.creditAccountId,
      debit: legName(r, 'debit', byAccount, me),
      credit: legName(r, 'credit', byAccount, me),
      actor: nameBook.person(r.actorId, 'Platform (auto)'),
    }
  })
}

export function matches(e: Entry, q: string): boolean {
  return [e.reference ?? '', e.milestone, e.contract, e.debit, e.credit, e.actor, TX_LABEL[e.type], STATUS[e.type].word].some((s) => s.toLowerCase().includes(q))
}

// A leading =, +, - or @ would be read as a formula by a spreadsheet, and titles are typed by people.
const csvEscape = (raw: string) => {
  const v = /^[=+\-@]/.test(raw) ? `'${raw}` : raw
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}
const pad = (n: number) => String(n).padStart(2, '0')
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const csvStamp = (at: string) => {
  const d = new Date(at)
  return `${isoDay(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function downloadCsv(name: string, header: string[], lines: string[][], note: string) {
  // BOM so spreadsheet apps read names as UTF-8.
  const blob = new Blob(['\uFEFF' + [header, ...lines].map((l) => l.map(csvEscape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `milestone-escrow-${name}-${isoDay(new Date())}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  toast.success('CSV downloaded', { description: note })
}

export function downloadLedgerCsv(entries: Entry[]) {
  downloadCsv(
    'journal',
    ['Date', 'Reference', 'Type', 'Milestone', 'Contract', 'Debit account', 'Credit account', 'Amount (INR)'],
    entries.map((e) => {
      const amount = e.amountPaise % 100 === 0 ? String(e.amountPaise / 100) : (e.amountPaise / 100).toFixed(2)
      return [csvStamp(e.createdAt), e.reference ?? '', TX_LABEL[e.type], unnumbered(e.milestone), e.contract, unnumbered(e.debit), unnumbered(e.credit), amount]
    }),
    `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}`,
  )
}

export { csvStamp }
