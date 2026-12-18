import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { MessageCircle, Plus } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { GLIDE } from '@/lib/motion'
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
        actions={
          <>
            {(user.role === 'CLIENT' || user.role === 'FREELANCER') && current && (
              <Button variant="outline" className="h-9 rounded-full bg-card" onClick={() => open({ kind: 'share', contract: current })}>
                <MessageCircle className="text-emerald-600" aria-hidden /> WhatsApp invite
              </Button>
            )}
            {user.role === 'CLIENT' && (
              <Button className="h-9 rounded-full" onClick={() => open({ kind: 'create-contract' })}>
                <Plus aria-hidden /> New contract
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap gap-1 border-b" role="tablist" aria-label="Filter by status">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key)
              setSelected(null)
            }}
            className={cn('relative px-3 pt-1 pb-3 text-sm transition-colors outline-none focus-visible:text-foreground', tab === t.key ? 'text-foreground' : 'text-muted-foreground hover:text-foreground')}
          >
            {t.label}
            <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] text-muted-foreground tabular">{counts[t.key]}</span>
            {tab === t.key && <motion.span layoutId="contracts-tab" transition={GLIDE} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground" />}
          </button>
        ))}
      </div>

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
