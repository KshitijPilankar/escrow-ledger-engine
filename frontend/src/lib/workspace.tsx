import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  api,
  isApiError,
  nameBook,
  type AccountRow,
  type ContractDetail,
  type LedgerViewRow,
  type OpenDisputeView,
  type SessionUser,
  type WalletSummary,
} from '@/lib/api'

export interface WorkspaceData {
  contracts: ContractDetail[]
  wallet: WalletSummary | null
  /** null = this role cannot read the ledger (arbitrator) */
  ledger: LedgerViewRow[] | null
  accounts: AccountRow[] | null
  disputes: OpenDisputeView[] | null
}

interface WorkspaceContextValue {
  data: WorkspaceData | null
  loading: boolean
  refreshing: boolean
  error: string
  lastUpdated: Date | null
  /** Silent re-read of everything (keeps current data on screen). */
  refresh: () => Promise<void>
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++
        out[i] = await task(items[i])
      }
    }),
  )
  return out
}

/** Swallows "your role cannot read this" so one forbidden panel never blanks the dashboard. */
async function optional<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p
  } catch (err) {
    if (isApiError(err) && (err.status === 403 || err.status === 404)) return null
    throw err
  }
}

async function loadWorkspace(user: SessionUser): Promise<WorkspaceData> {
  const role = user.role
  const [summaries, wallet, ledger, accounts, disputes] = await Promise.all([
    api.contracts.list(),
    role === 'ARBITRATOR' ? Promise.resolve(null) : optional(api.wallet.get()),
    role === 'ARBITRATOR' ? Promise.resolve(null) : optional(api.inspector.ledger()),
    role === 'ADMIN' ? optional(api.inspector.accounts()) : Promise.resolve(null),
    role === 'ARBITRATOR' || role === 'ADMIN' ? optional(api.disputes.queue()) : Promise.resolve(null),
  ])
  const contracts = await mapLimit(summaries, 6, (c) => api.contracts.get(c.id))
  for (const c of contracts) {
    nameBook.addContract(c)
    for (const m of c.milestones) nameBook.addMilestone(m.id, m.title, c.id)
  }
  if (disputes) nameBook.absorb(disputes)
  if (ledger) nameBook.absorb(ledger)
  return { contracts, wallet, ledger, accounts, disputes }
}

export function WorkspaceProvider({ user, children }: { user: SessionUser; children: ReactNode }) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const seq = useRef(0)

  const run = useCallback(async () => {
    const mine = ++seq.current
    setRefreshing(true)
    try {
      const next = await loadWorkspace(user)
      if (mine !== seq.current) return
      setData(next)
      setError('')
      setLastUpdated(new Date())
    } catch (err) {
      if (mine !== seq.current) return
      setError(err instanceof Error ? err.message : 'We could not load your workspace.')
    } finally {
      if (mine === seq.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [user])

  useEffect(() => {
    void run()
  }, [run])

  const value = useMemo(() => ({ data, loading, refreshing, error, lastUpdated, refresh: run }), [data, loading, refreshing, error, lastUpdated, run])
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>')
  return ctx
}

/* ---------------------------------------------------------------- derived money figures */

export interface EscrowTotals {
  pending: number
  locked: number
  disputed: number
  released: number
  refunded: number
  total: number
}

export function escrowTotals(contracts: ContractDetail[]): EscrowTotals {
  const t: EscrowTotals = { pending: 0, locked: 0, disputed: 0, released: 0, refunded: 0, total: 0 }
  for (const c of contracts) {
    for (const m of c.milestones) {
      const a = m.amountPaise
      switch (m.status) {
        case 'PENDING_FUNDING':
          t.pending += a
          break
        case 'FUNDED':
        case 'SUBMITTED':
          t.locked += a
          break
        case 'DISPUTED':
          t.disputed += a
          break
        case 'RELEASED':
          t.released += a
          break
        case 'REFUNDED':
          t.refunded += a
          break
        default:
          continue
      }
      t.total += a
    }
  }
  return t
}
