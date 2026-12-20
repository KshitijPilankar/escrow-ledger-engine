import { formatInrShort } from '@/lib/api'

// One plan drives the whole calculator page. All money here is whole rupees, so no split can produce paise.

export const MIN_TOTAL = 5_000
export const MAX_TOTAL = 500_000
export const PRESETS = [30_000, 120_000, 350_000] as const
export const COUNTS = [2, 3, 4, 5] as const
export const WEEKS = [1, 2, 3, 4] as const
export const PHASES = ['Discovery', 'Design', 'Build', 'Review & polish', 'Launch'] as const

/** No milestone can be weighted below this, so every one is worth funding. */
const MIN_SHARE = 5

export type Count = (typeof COUNTS)[number]
export type Weeks = (typeof WEEKS)[number]
export type Mode = 'equal' | 'custom'

export interface Plan {
  total: number
  count: Count
  weeks: Weeks
  mode: Mode
  /** Whole percentages that add up to 100. Each count keeps its own, so trying another count loses nothing. */
  weights: Record<Count, readonly number[]>
}

export const FIRST_PLAN: Plan = {
  total: 120_000,
  count: 3,
  weeks: 2,
  mode: 'equal',
  weights: { 2: [40, 60], 3: [30, 40, 30], 4: [20, 25, 35, 20], 5: [10, 20, 40, 20, 10] },
}

/** The projects the hero card cycles through, each split by the default weights for its count. */
export const SHOWCASE: readonly { name: string; total: number; count: Count }[] = [
  { name: 'Brand Identity', total: 30_000, count: 2 },
  { name: 'Product Landing Page', total: 120_000, count: 3 },
  { name: 'Full-Stack MVP', total: 350_000, count: 4 },
]

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
export const clampTotal = (n: number) => clamp(Math.round(n), MIN_TOTAL, MAX_TOTAL)
export const rupees = (n: number) => formatInrShort(n * 100)

/**
 * Splits `whole` into whole numbers in proportion to `parts`, by largest remainder: round every share down, then give
 * the units left over to the shares that lost the most. The result always adds up to `whole`.
 */
function apportion(parts: readonly number[], whole: number): number[] {
  const sum = parts.reduce((a, b) => a + b, 0)
  const exact = parts.map((part) => (sum ? (whole * part) / sum : whole / parts.length))
  const out = exact.map(Math.floor)
  const left = whole - out.reduce((a, b) => a + b, 0)
  const order = exact.map((_, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]))
  for (const i of order.slice(0, left)) out[i] += 1
  return out
}

/** Percentages of the total: whole ones in custom mode, and the same exact share for every milestone in equal mode. */
export const sharesOf = ({ mode, count, weights }: Plan): readonly number[] => (mode === 'equal' ? Array<number>(count).fill(100 / count) : weights[count])

/** At most one decimal: 40%, 33.3%. */
export const percent = (share: number) => `${Number(share.toFixed(1))}%`

/** Whole-rupee amounts. The last milestone takes whatever rounding leaves, so they always add up to the total. */
export function amountsOf(plan: Plan): number[] {
  const { total } = plan
  // Hundreds read better on a large project; on a small one they would bend the weights.
  const unit = total >= 10_000 ? 100 : 1
  const first = sharesOf(plan)
    .slice(0, -1)
    .map((share) => Math.round((total * share) / 100 / unit) * unit)
  return [...first, total - first.reduce((a, b) => a + b, 0)]
}

/** Sets one weight and scales the others to fill the rest, in whole percentages that add up to exactly 100. */
export function rebalance(weights: readonly number[], index: number, wanted: number): number[] {
  const others = weights.length - 1
  const value = clamp(Math.round(wanted), MIN_SHARE, 100 - MIN_SHARE * others)
  const free = 100 - value - MIN_SHARE * others
  const next = apportion(weights.filter((_, i) => i !== index).map((w) => w - MIN_SHARE), free).map((n) => MIN_SHARE + n)
  next.splice(index, 0, value)
  return next
}

/** Each milestone is locked when the one before it is due. */
export function datesOf({ count, weeks }: Plan, start: Date) {
  const after = (n: number) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + n * weeks * 7)
  return Array.from({ length: count }, (_, i) => ({ lock: after(i), due: after(i + 1) }))
}

const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
export const day = (d: Date) => dayMonth.format(d)

export const feeOn = (total: number, percent: number) => Math.round((total * percent) / 100)
