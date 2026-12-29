import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { formatInrShort, formatWhenFull } from '@/lib/api'
import { CopyButton } from './CopyButton'

export type PrintKind = 'FUND' | 'RELEASE' | 'REFUND' | 'PAYOUT'

const HEADINGS: Record<PrintKind, string> = {
  FUND: 'Funds locked',
  RELEASE: 'Payout released',
  REFUND: 'Refunded',
  PAYOUT: 'Withdrawn',
}

/** A torn-off bottom edge: 24 teeth, 6 px deep. */
const TEETH = 24
const SERRATED = `polygon(0 0, 100% 0, ${Array.from({ length: TEETH * 2 + 1 }, (_, i) => {
  const x = 100 - (i * 100) / (TEETH * 2)
  return `${x.toFixed(3)}% ${i % 2 ? '100%' : 'calc(100% - 6px)'}`
}).join(', ')})`

function Line({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <dt className="shrink-0 text-[#8d8d9c]">{label}</dt>
      <dd className="flex min-w-0 items-center justify-end gap-1 text-right break-words">{children}</dd>
    </div>
  )
}

/**
 * The escrow receipt slides out of a slot like thermal paper (~850 ms). Monochrome and dark in both themes.
 * `entryId` is the ledger transaction; while the ledger is still being re-read it shows as pending.
 */
export function ReceiptPrinter({ kind, title, amountPaise, entryId, at }: { kind: PrintKind; title: string; amountPaise: number; entryId: number | null | undefined; at: string | null }) {
  const reduce = useReducedMotion()
  return (
    <div data-receipt-printer className="mx-auto w-full max-w-[300px] text-left">
      <div aria-hidden className="relative z-10 h-2.5 rounded-full border border-white/10 bg-[#050507] shadow-[inset_0_2px_3px_rgba(0,0,0,0.9)]" />
      {/* The clip is the slot: paper above it is still inside the printer. */}
      <div className="-mt-1 overflow-hidden px-2.5">
        <motion.div
          initial={reduce ? false : { transform: 'translateY(-101%)' }}
          animate={{ transform: 'translateY(0%)' }}
          transition={{ duration: 0.85, ease: [0.3, 0.7, 0.35, 1] }}
          style={{ clipPath: SERRATED }}
          className="bg-[#17171d] px-4 pt-4 pb-5 font-mono text-[12px] leading-4 text-[#e9e9ef]"
        >
          <p className="text-center text-[11px] tracking-[0.2em] uppercase">Milestone Escrow</p>
          <p className="mt-0.5 text-center text-[11px] text-[#8d8d9c]">{HEADINGS[kind]}</p>
          <dl className="mt-3 border-t border-dashed border-white/20 pt-2">
            <Line label="Milestone">{title}</Line>
            <Line label="Amount">
              <span className="text-[15px] font-semibold tabular-nums">{formatInrShort(amountPaise)}</span>
            </Line>
            <Line label="Ledger entry">
              {entryId === undefined ? (
                <span className="text-[#8d8d9c]">Visible to both parties</span>
              ) : entryId === null ? (
                <span className="text-[#8d8d9c]">Recording…</span>
              ) : (
                <>
                  <span className="tabular-nums">#{entryId}</span>
                  <CopyButton value={String(entryId)} label="Copy ledger entry ID" className="-my-1.5 text-[#8d8d9c] hover:bg-white/10 hover:text-white" />
                </>
              )}
            </Line>
            <Line label="Net drift">
              <span className="tabular-nums">₹0</span>
            </Line>
            <Line label="Time">
              <span className="tabular-nums">{at ? formatWhenFull(at) : '—'}</span>
            </Line>
          </dl>
          <p className="mt-2 border-t border-dashed border-white/20 pt-2 text-center text-[11px] text-[#8d8d9c]">Double-entry · append-only</p>
        </motion.div>
      </div>
    </div>
  )
}
