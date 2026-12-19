import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { FilterTabs } from '@/components/filter-tabs'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatInrShort, type ContractStatus, type SessionUser } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { useWorkspace } from '@/lib/workspace'
import { PageHeader } from './page-header'
import { useActions } from './workspace/actions'
import { ContractsWorkspace } from './workspace/ContractsWorkspace'

type Tab = 'ALL' | ContractStatus

const TABS: { key: Tab; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'ACTIVE', label: 'Active' },
  { key: 'DRAFT', label: 'Draft' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
]

export default function ContractsPage() {
  const { user } = useSession() as { user: SessionUser }
  const { data, loading } = useWorkspace()
  const { open } = useActions()
  const location = useLocation()
  const [tab, setTab] = useState<Tab>('ALL')
  const [selected, setSelected] = useState<number | null>(null)
  const [highlight, setHighlight] = useState<number | null>(null)

  // Jumps from Cmd+K, the overview or the disputes centre arrive as router state.
  useEffect(() => {
    const st = location.state as { contractId?: number; milestoneId?: number } | null
    if (!st?.contractId) return
    setTab('ALL')
    setSelected(st.contractId)
    setHighlight(st.milestoneId ?? null)
    const t = window.setTimeout(() => setHighlight(null), 2600)
    return () => window.clearTimeout(t)
  }, [location.state])

  const contracts = useMemo(() => data?.contracts ?? [], [data])
  const counts = useMemo(() => {
    const c: Record<Tab, number> = { ALL: contracts.length, ACTIVE: 0, DRAFT: 0, COMPLETED: 0, CANCELLED: 0 }
    for (const x of contracts) c[x.status] += 1
    return c
  }, [contracts])
  const visible = tab === 'ALL' ? contracts : contracts.filter((c) => c.status === tab)
  const current = visible.find((c) => c.id === selected) ?? visible[0] ?? null
  const total = contracts.reduce((s, c) => s + c.milestones.filter((m) => m.status !== 'CANCELLED').reduce((a, m) => a + m.amountPaise, 0), 0)

  if (loading && !data) {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-12 w-72" />
        <Skeleton className="h-10 w-96" />
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${contracts.length} contract${contracts.length === 1 ? '' : 's'} · ${formatInrShort(total)} under contract`}
        title="Contracts"
      />

      <FilterTabs
        id="contracts"
        label="Filter by status"
        tabs={TABS.map((t) => ({ ...t, count: counts[t.key] }))}
        value={tab}
        onChange={(key) => {
          setTab(key)
          setSelected(null)
        }}
      />

      {contracts.length > 0 && visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">No {TABS.find((t) => t.key === tab)?.label.toLowerCase()} contracts.</div>
      ) : (
        <ContractsWorkspace
          contracts={visible}
          user={user}
          selectedId={current?.id ?? null}
          onSelect={(id) => {
            setSelected(id)
            setHighlight(null)
          }}
          highlightMilestone={highlight}
          showList={contracts.length > 1}
          emptyAction={
            user.role === 'CLIENT' ? (
              <Button className="h-10 rounded-full" onClick={() => open({ kind: 'create-contract' })}>
                <Plus aria-hidden /> Create your first contract
              </Button>
            ) : undefined
          }
        />
      )}
    </div>
  )
}
