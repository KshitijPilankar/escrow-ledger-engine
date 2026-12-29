import { useEffect, useState } from 'react'
import NumberFlow from '@number-flow/react'
import { cn } from 'cn'
import { formatInr, formatInrShort } from '@/lib/api'

const TIMING = { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }

/**
 * A rupee figure that rolls digit by digit (Indian grouping). Takes integer paise.
 * `short` drops ".00" on whole rupees. `from` is where a figure that has just appeared starts rolling.
 * `serif` sets the ₹ in the UI font beside serif digits (neither serif ships the sign).
 */
export function OdometerAmount({
  paise,
  from,
  short = false,
  serif = false,
  animated = true,
  className,
}: {
  paise: number
  from?: number
  short?: boolean
  serif?: boolean
  /** Off while a slider is being dragged, so figures keep up with the finger. */
  animated?: boolean
  className?: string
}) {
  const [shown, setShown] = useState(() => from ?? paise)
  useEffect(() => setShown(paise), [paise])
  const decimals = short && Math.round(shown) % 100 === 0 ? 0 : 2

  return (
    <span className={cn('whitespace-nowrap tabular-nums', serif && 'figure-serif', className)}>
      <span className="sr-only">{(short ? formatInrShort : formatInr)(paise)}</span>
      <span aria-hidden className="inline-flex items-baseline">
        {shown < 0 && '−'}
        <span className={cn(serif && 'mr-[0.06em] font-sans text-[0.86em] font-normal tracking-normal opacity-80')}>₹</span>
        <NumberFlow
          value={Math.abs(shown) / 100}
          locales="en-IN"
          format={{ minimumFractionDigits: decimals, maximumFractionDigits: decimals }}
          transformTiming={TIMING}
          spinTiming={TIMING}
          opacityTiming={{ duration: 200, easing: 'ease-out' }}
          animated={animated}
          style={{ '--number-flow-mask-height': '0.12em', lineHeight: 1 } as React.CSSProperties}
        />
      </span>
    </span>
  )
}
