import { useEffect, useState } from 'react'
import { api, type ContractDetail, type MilestoneDisputeView, type MilestoneResponse } from '@/lib/api'

export interface Case {
  view: MilestoneDisputeView
  contract: ContractDetail
  milestone: MilestoneResponse
}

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

/**
 * Every dispute, open and decided, on every milestone this user can see, newest first. The queue
 * endpoint only lists open ones, so anything that talks about past disputes must read these.
 */
export function useCases(contracts: ContractDetail[] | undefined, version: Date | null) {
  const [cases, setCases] = useState<Case[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!contracts) return
    let alive = true
    const targets = contracts.flatMap((c) => c.milestones.filter((m) => m.latestDisputeStatus !== null).map((m) => ({ c, m })))
    mapLimit(targets, 6, async ({ c, m }) => {
      const views = await api.milestones.disputes(m.id)
      return views.map((view) => ({ view, contract: c, milestone: m }))
    })
      .then((lists) => {
        if (!alive) return
        setCases(lists.flat().sort((a, b) => b.view.openedAt.localeCompare(a.view.openedAt)))
        setError('')
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : 'We could not load the disputes.'))
    return () => {
      alive = false
    }
  }, [contracts, version])
  return { cases, error }
}
