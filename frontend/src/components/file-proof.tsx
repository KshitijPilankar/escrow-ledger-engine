import { useState } from 'react'
import { BadgeCheck, ChevronDown } from 'lucide-react'
import { cn } from 'cn'
import { CopyButton } from '@/components/motion/CopyButton'

function TechnicalDetails({ sha256 }: { sha256: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 rounded-md py-1 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        Technical details <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 rounded-lg bg-muted p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">File fingerprint (SHA-256), recorded at upload</p>
            <CopyButton value={sha256} label="Copy file fingerprint" />
          </div>
          <p className="mt-2 font-mono text-xs leading-relaxed break-all">{sha256}</p>
        </div>
      )}
    </div>
  )
}

/** Plain-language proof that a delivered file is the original. The raw fingerprint is only offered when `technical` is set. */
export function FileProof({ sha256, technical = false, className }: { sha256: string | null | undefined; technical?: boolean; className?: string }) {
  if (!sha256) return null
  return (
    <div className={className}>
      <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
        <BadgeCheck className="size-4 shrink-0" aria-hidden /> Original file, unchanged since upload
      </p>
      {technical && <TechnicalDetails sha256={sha256} />}
    </div>
  )
}
