/*
 * Overview (/app/dashboard). Renders the final unified design.
 *
 * TEMPORARY: the earlier candidates in `overview-variants/` stay as a backup. Add `?compare=1` to the
 * URL to bring back the floating switcher (Final · V1–V4; `&v=1..4|final` picks one, remembered in
 * localStorage). Without `?compare=1` the switcher is hidden and Final always renders.
 */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { cn } from 'cn'
import OverviewFinal from './overview/OverviewFinal'
import OverviewV1 from './overview-variants/OverviewV1'
import OverviewV2 from './overview-variants/OverviewV2'
import OverviewV3 from './overview-variants/OverviewV3'
import OverviewV4 from './overview-variants/OverviewV4'

type Variant = 'final' | 'v1' | 'v2' | 'v3' | 'v4'

const VARIANTS: { id: Variant; short: string; label: string; Component: () => React.ReactElement }[] = [
  { id: 'final', short: 'Final', label: '', Component: OverviewFinal },
  { id: 'v1', short: 'V1', label: 'Original', Component: OverviewV1 },
  { id: 'v2', short: 'V2', label: 'Minimal', Component: OverviewV2 },
  { id: 'v3', short: 'V3', label: 'Mercury', Component: OverviewV3 },
  { id: 'v4', short: 'V4', label: 'Executive', Component: OverviewV4 },
]

const STORAGE_KEY = 'overview-variant'

function parse(raw: string | null): Variant | null {
  if (!raw) return null
  const v = raw.toLowerCase()
  if (v === 'final' || v === 'f') return 'final'
  const n = v.replace(/^v?/, 'v')
  return VARIANTS.some((x) => x.id === n) ? (n as Variant) : null
}

function stored(): Variant | null {
  try {
    return parse(localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

function CompareSwitcher({ value, onChange }: { value: Variant; onChange: (v: Variant) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Compare Overview designs"
      className="fixed right-4 bottom-4 z-40 flex items-center gap-1 rounded-full border bg-card p-1 pl-3 text-xs shadow-lg shadow-black/5 dark:border-white/[0.1] dark:bg-[#15151b] dark:shadow-black/40"
    >
      <span className="mr-1 font-medium text-muted-foreground">Compare</span>
      {VARIANTS.map((v) => {
        const on = v.id === value
        return (
          <button
            key={v.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(v.id)}
            className={cn(
              'rounded-full px-2.5 py-1 whitespace-nowrap transition-colors duration-150 ease-out outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              on ? 'bg-foreground font-medium text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground dark:hover:bg-white/[0.06]',
            )}
          >
            <span className="tabular">{v.short}</span>
            {v.label && <span className="hidden sm:inline"> {v.label}</span>}
          </button>
        )
      })}
    </div>
  )
}

function Compare() {
  const [params, setParams] = useSearchParams()
  const [picked, setPicked] = useState<Variant>(() => stored() ?? 'final')
  // ?v= wins over the stored choice and becomes the new stored choice.
  const variant = parse(params.get('v')) ?? picked

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, variant)
    } catch {
      /* private mode: the choice just isn't remembered */
    }
  }, [variant])

  function choose(v: Variant) {
    setPicked(v)
    const next = new URLSearchParams(params)
    next.set('v', v === 'final' ? 'final' : v.slice(1))
    setParams(next, { replace: true })
  }

  const Active = VARIANTS.find((v) => v.id === variant)!.Component

  return (
    // Bottom padding keeps the floating switcher off the last row.
    <div className="pb-14">
      <Active key={variant} />
      <CompareSwitcher value={variant} onChange={choose} />
    </div>
  )
}

export default function Dashboard() {
  const [params] = useSearchParams()
  return params.get('compare') === '1' ? <Compare /> : <OverviewFinal />
}
