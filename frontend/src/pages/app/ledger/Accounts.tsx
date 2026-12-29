/*
 * Accounts and balances, filtered by kind. Zero-balance escrows stay folded away until asked for.
 */
import { useState } from 'react'
import { ChevronRight, Wallet } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from 'cn'
import { EmptyState } from '@/components/empty-state'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { formatInrShort, nameBook, type AccountRow, type AccountType, type ContractDetail, type SessionUser } from '@/lib/api'
import { ACCOUNT_TYPE_LABEL } from '@/lib/domain'
import { RULE, Segmented, STROKE, SURFACE } from '../overview/parts'
import { stampLine } from '../payments/model'
import { CTA, PRESS } from '../workspace/press'
import type { PickedAccount } from './Entries'
import { accountName, type Entry } from './model'

type AccountFilter = 'ALL' | 'WALLET' | 'ESCROW'

const HEAD = 'px-3 py-2.5 text-left text-xs font-medium text-muted-foreground first:pl-5 last:pr-5'
const CELL = 'px-3 py-3.5 first:pl-5 last:pr-5'
const ORDER: Record<AccountType, number> = { EXTERNAL: 0, SETTLEMENT: 1, ESCROW: 2, WALLET: 3 }

const money = (paise: number) => `${paise < 0 ? '−' : ''}${formatInrShort(Math.abs(paise))}`

export function Accounts({
  accounts,
  entries,
  contracts,
  user,
  busy,
  onOpen,
}: {
  accounts: AccountRow[]
  entries: Entry[]
  contracts: ContractDetail[]
  user: SessionUser
  busy: boolean
  onOpen: (account: PickedAccount) => void
}) {
  const [filter, setFilter] = useState<AccountFilter>('ALL')
  const [showEmpty, setShowEmpty] = useState(false)
  const ofType = accounts.filter((a) => filter === 'ALL' || a.type === filter)
  // Every closed milestone leaves an empty escrow account behind; wallets always show.
  const isEmpty = (a: AccountRow) => a.type === 'ESCROW' && a.balancePaise === 0
  const empty = ofType.filter(isEmpty).length
  const isMine = (a: AccountRow) => a.type === 'WALLET' && a.userId === user.id
  const hidden = showEmpty ? 0 : empty
  // Your own wallet stays last, whether or not the empty escrows are unfolded.
  const rows = (showEmpty ? ofType : ofType.filter((a) => !isEmpty(a))).sort(
    (a, b) => Number(isMine(a)) - Number(isMine(b)) || Number(isEmpty(a)) - Number(isEmpty(b)) || ORDER[a.type] - ORDER[b.type] || b.balancePaise - a.balancePaise,
  )

  // The gateway is where money came from and settlement is where it left to; neither is money held.
  const held = rows.reduce((s, a) => s + (a.type === 'EXTERNAL' || a.type === 'SETTLEMENT' ? 0 : a.balancePaise), 0)
  const narrowed = filter !== 'ALL'
  // Entries arrive newest first, so the first one seen for an account is its latest.
  const lastSeen = new Map<number, string>()
  for (const e of entries) for (const id of [e.debitId, e.creditId]) if (!lastSeen.has(id)) lastSeen.set(id, e.createdAt)
  const contractOf = (milestoneId: number | null) => contracts.find((c) => c.milestones.some((m) => m.id === milestoneId))?.title

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Account type"
          options={[
            { id: 'ALL', label: 'All' },
            { id: 'WALLET', label: 'Wallets' },
            { id: 'ESCROW', label: 'Escrow' },
          ]}
          value={filter}
          onChange={setFilter}
        />
        {user.role === 'ADMIN' && <p className="text-xs text-muted-foreground">The gateway is negative by exactly what it paid in; payout settlement holds what was withdrawn.</p>}
      </div>

      <div className={cn(SURFACE, 'mt-3 overflow-hidden')}>
        <table className="w-full table-fixed text-[13.5px]">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                Account
              </th>
              <th scope="col" className={cn(HEAD, 'hidden w-52 md:table-cell')}>
                Last activity
              </th>
              <th scope="col" className={cn(HEAD, 'hidden w-32 sm:table-cell')}>
                Type
              </th>
              <th scope="col" className={cn(HEAD, 'w-36 text-right')}>
                Balance
              </th>
            </tr>
          </thead>
          <tbody className={cn('transition-opacity duration-150', busy && 'opacity-60')}>
            {rows.map((a) => {
              const escrow = a.type === 'ESCROW'
              const title = escrow ? nameBook.milestone(a.milestoneId ?? -1) || 'A milestone' : accountName(a, user)
              const contract = escrow ? contractOf(a.milestoneId) : undefined
              return (
                <tr key={a.id} className={cn('relative border-t', escrow && 'group transition-colors duration-150 ease-out hover:bg-slate-50/80 dark:hover:bg-white/[0.03]', RULE)}>
                  <td className={cn(CELL, 'break-words')}>
                    {escrow ? (
                      <button
                        type="button"
                        onClick={() => onOpen({ id: a.id, label: title })}
                        aria-label={`${title}. View entries`}
                        className="cursor-pointer rounded-sm text-left font-medium outline-none after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring/50"
                      >
                        {title}
                      </button>
                    ) : (
                      <span className="font-medium">{title}</span>
                    )}
                    {contract && <span className="block text-muted-foreground">{contract}</span>}
                  </td>
                  <td className={cn(CELL, 'hidden whitespace-nowrap text-muted-foreground tabular md:table-cell')}>
                    {lastSeen.has(a.id) ? <time dateTime={lastSeen.get(a.id)}>{stampLine(lastSeen.get(a.id)!)}</time> : <span aria-label="no activity">—</span>}
                  </td>
                  <td className={cn(CELL, 'hidden text-muted-foreground sm:table-cell')}>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                  <td className={cn(CELL, 'text-right font-medium whitespace-nowrap tabular')}>
                    {money(a.balancePaise)}
                    {escrow && (
                      <ChevronRight className="pointer-events-none absolute top-1/2 right-1 size-4 -translate-y-1/2 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100" strokeWidth={STROKE} aria-hidden />
                    )}
                  </td>
                </tr>
              )
            })}
            {rows.length === 0 && (
              <tr className={cn('border-t', RULE)}>
                <td colSpan={4}>
                  <EmptyState
                    icon={Wallet}
                    title="No accounts to show"
                    line={empty > 0 ? 'No account of this kind holds money right now.' : 'No accounts of this kind yet.'}
                    action={
                      empty > 0 ? (
                        <Button className={cn(CTA, PRESS)} onClick={() => setShowEmpty(true)}>
                          Show empty accounts
                        </Button>
                      ) : (
                        <Button asChild className={cn(CTA, PRESS)}>
                          <Link to="/contracts">Go to contracts</Link>
                        </Button>
                      )
                    }
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-5 py-2 text-xs text-muted-foreground tabular', RULE)}>
          <span role="status">
            {hidden > 0
              ? `${rows.length} active ${rows.length === 1 ? 'account' : 'accounts'} · ${hidden} zero-balance hidden`
              : `${rows.length < accounts.length ? `Showing ${rows.length} of ` : ''}${accounts.length} ${accounts.length === 1 ? 'account' : 'accounts'}`}
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {narrowed && (
              <Button
                variant="ghost"
                size="sm"
                className={PRESS}
                onClick={() => setFilter('ALL')}
              >
                Reset filters
              </Button>
            )}
            {filter !== 'WALLET' && (
              <label className={cn('flex items-center gap-2', empty === 0 && 'opacity-50')}>
                <Switch checked={showEmpty && empty > 0} disabled={empty === 0} onCheckedChange={setShowEmpty} />
                Show zero-balance escrows
              </label>
            )}
            <span className="text-[13px] font-medium text-foreground">Total balance · {money(held)}</span>
          </div>
        </div>
      </div>
    </>
  )
}
