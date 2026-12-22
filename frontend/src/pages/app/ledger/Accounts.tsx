/*
 * Accounts and balances, filtered by kind. Empty accounts stay folded away until asked for.
 */
import { useState } from 'react'
import { cn } from 'cn'
import { Switch } from '@/components/ui/switch'
import { formatInrShort, type AccountRow, type AccountType, type SessionUser } from '@/lib/api'
import { ACCOUNT_TYPE_LABEL } from '@/lib/domain'
import { RULE, Segmented, SURFACE } from '../overview/parts'
import { accountName } from './model'

type AccountFilter = 'ALL' | 'WALLET' | 'ESCROW'

const HEAD = 'px-3 py-2.5 text-left text-xs font-medium text-muted-foreground first:pl-5 last:pr-5'
const CELL = 'px-3 py-3.5 first:pl-5 last:pr-5'
const ORDER: Record<AccountType, number> = { EXTERNAL: 0, ESCROW: 1, WALLET: 2 }

export function Accounts({ accounts, user }: { accounts: AccountRow[]; user: SessionUser }) {
  const [filter, setFilter] = useState<AccountFilter>('ALL')
  const [showEmpty, setShowEmpty] = useState(false)
  const ofType = accounts.filter((a) => filter === 'ALL' || a.type === filter)
  // Every closed milestone leaves an empty escrow account behind; your own wallet always shows.
  const isEmpty = (a: AccountRow) => a.balancePaise === 0 && a.userId !== user.id
  const empty = ofType.filter(isEmpty).length
  const rows = (showEmpty ? ofType : ofType.filter((a) => !isEmpty(a))).sort(
    (a, b) => Number(isEmpty(a)) - Number(isEmpty(b)) || ORDER[a.type] - ORDER[b.type] || b.balancePaise - a.balancePaise,
  )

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
        <p className="text-xs text-muted-foreground">
          {user.role === 'ADMIN' ? 'The gateway is negative by exactly what it paid in.' : 'Your wallet and the escrow accounts of your milestones.'}
        </p>
      </div>

      <div className={cn(SURFACE, 'mt-3 overflow-hidden')}>
        <table className="w-full table-fixed text-[13.5px]">
          <thead>
            <tr>
              <th scope="col" className={HEAD}>
                Account
              </th>
              <th scope="col" className={cn(HEAD, 'hidden w-32 sm:table-cell')}>
                Type
              </th>
              <th scope="col" className={cn(HEAD, 'w-36 text-right')}>
                Balance
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id} className={cn('border-t transition-colors duration-150 ease-out hover:bg-slate-50/80 dark:hover:bg-white/[0.03]', RULE)}>
                <td className={cn(CELL, 'font-medium break-words')}>{accountName(a, user)}</td>
                <td className={cn(CELL, 'hidden text-muted-foreground sm:table-cell')}>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                <td className={cn(CELL, 'text-right font-medium whitespace-nowrap tabular')}>
                  {a.balancePaise < 0 ? '−' : ''}
                  {formatInrShort(Math.abs(a.balancePaise))}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr className={cn('border-t', RULE)}>
                <td colSpan={3} className="px-5 py-12 text-center text-muted-foreground">
                  {empty > 0 ? 'No account of this kind holds money right now.' : 'No accounts of this kind yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className={cn('flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t px-5 py-2 text-xs text-muted-foreground tabular', RULE)}>
          <span role="status">
            Showing {rows.length} of {accounts.length} accounts
          </span>
          {empty > 0 && (
            <label className="flex items-center gap-2">
              <Switch checked={showEmpty} onCheckedChange={setShowEmpty} />
              Show empty accounts
            </label>
          )}
        </div>
      </div>
    </>
  )
}
