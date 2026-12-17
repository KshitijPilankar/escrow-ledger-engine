import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Fingerprint, Printer, Timer } from 'lucide-react'
import { cn } from 'cn'
import { Slider } from '@/components/ui/slider'
import { formatInr } from '@/lib/api'
import { EASE_OUT } from '../site-config'
import { LightBand, Reveal, SectionHead } from '../parts'

function Tile({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('relative overflow-hidden rounded-xl bg-alabaster-2', className)}>{children}</div>
}

function CardText({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 max-w-xl">
      <h3 className="text-lg font-medium tracking-[-0.01em] text-ink">{title}</h3>
      <p className="mt-1.5 text-[16px] leading-relaxed text-ink-2">{children}</p>
    </div>
  )
}

/* ------------------------------------------------------------ review window */

function ReviewWindowCard() {
  const [hours, setHours] = useState(30)
  const released = hours >= 72
  const left = Math.max(0, 72 - hours)
  return (
    <div>
      <Tile className="flex min-h-[300px] flex-col justify-between p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-ink-2">Logo & identity system · {formatInr(3_500_000)}</p>
            <AnimatePresence mode="wait">
              <motion.p
                key={released ? 'r' : 'w'}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="mt-2 text-[2rem] leading-none font-medium tracking-[-0.03em] text-ink tabular sm:text-[2.5rem]"
              >
                {released ? 'Released' : `${left}h left`}
              </motion.p>
            </AnimatePresence>
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors',
              released ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-ink',
            )}
          >
            {released ? <CheckCircle2 className="size-4" aria-hidden /> : <Timer className="size-4" aria-hidden />}
            {released ? 'Paid to Priya automatically' : 'Waiting for Aarav to review'}
          </span>
        </div>

        <div className="mt-10">
          <Slider min={0} max={72} step={1} value={[hours]} onValueChange={([v]) => setHours(v)} aria-label="Hours since delivery" />
          <div className="mt-3 flex justify-between text-xs text-ink-2 tabular">
            <span>Delivered</span>
            <span>{released ? 'Window closed · auto-released' : `${hours}h since delivery · drag to fast-forward`}</span>
            <span>72h</span>
          </div>
        </div>
      </Tile>
      <CardText title="Review windows that end on time">Silence is not a way to avoid paying. When the window closes, the scheduler releases the money and writes it to the audit trail.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ SHA-256 */

async function sha256(text: string): Promise<string | null> {
  if (!globalThis.crypto?.subtle) return null
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function HashCard() {
  const [text, setText] = useState('brand-identity-v2.zip')
  const [hash, setHash] = useState<string | null>('')
  useEffect(() => {
    let alive = true
    void sha256(text).then((h) => alive && setHash(h))
    return () => {
      alive = false
    }
  }, [text])
  return (
    <div>
      <Tile className="flex min-h-[300px] flex-col p-6">
        <Fingerprint className="size-6 text-primary" aria-hidden />
        <label htmlFor="hash-input" className="mt-5 text-sm text-ink-2">
          Type anything: a file name, a sentence
        </label>
        <input
          id="hash-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={120}
          className="mt-2 h-10 w-full rounded-lg border border-ink/10 bg-white px-3 text-[15px] text-ink outline-none focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-ring/40"
        />
        <p className="mt-auto pt-5 font-mono text-[11.5px] leading-relaxed break-all text-ink" aria-live="polite">
          {hash === null ? 'Fingerprinting needs a secure context (https or localhost).' : hash}
        </p>
      </Tile>
      <CardText title="SHA-256 on every delivery">Change one character and the fingerprint changes completely. Arbitrators see exactly the file that was delivered.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ receipt */

function ReceiptCard() {
  return (
    <div>
      <Tile className="grid min-h-[300px] place-items-center p-6">
        <motion.div whileHover={{ y: -6, rotate: -1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className="w-full max-w-[250px] rounded-lg bg-white p-5 shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
          <div className="flex items-center justify-between">
            <p className="text-[11px] tracking-[0.18em] text-ink-2 uppercase">Escrow receipt</p>
            <Printer className="size-3.5 text-ink-2" aria-hidden />
          </div>
          <p className="mt-4 text-sm text-ink-2">Released to Priya Nair</p>
          <p className="text-2xl font-medium tracking-[-0.02em] text-ink tabular">{formatInr(3_500_000)}</p>
          <div className="mt-4 space-y-1.5 border-t border-dashed border-ink/15 pt-3 text-xs text-ink-2">
            <p className="flex justify-between">
              <span>Reference</span>
              <span className="font-mono text-ink">ESC-7K2Q-91F</span>
            </p>
            <p className="flex justify-between">
              <span>Fee</span>
              <span className="text-ink tabular">₹0.00</span>
            </p>
            <p className="flex justify-between">
              <span>Ledger</span>
              <span className="text-emerald-700">Balanced</span>
            </p>
          </div>
        </motion.div>
      </Tile>
      <CardText title="Instant INR receipts">Every release and refund has a printable, bank-statement style certificate with a reference you can read aloud.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ paise-exact */

function PaiseCard() {
  const [exact, setExact] = useState(true)
  return (
    <div>
      <Tile className="flex min-h-[300px] flex-col justify-between gap-8 p-6 sm:p-8">
        <div className="inline-grid w-fit grid-cols-2 rounded-full bg-white p-1 text-sm" role="radiogroup" aria-label="Number format">
          {[
            [false, 'Floating point'],
            [true, 'Whole paise'],
          ].map(([v, label]) => (
            <button
              key={String(v)}
              type="button"
              role="radio"
              aria-checked={exact === v}
              onClick={() => setExact(v as boolean)}
              className={cn('relative rounded-full px-4 py-1.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50', exact === v ? 'text-white' : 'text-ink-2 hover:text-ink')}
            >
              {exact === v && <motion.span layoutId="paise-pill" className="absolute inset-0 rounded-full bg-ink" transition={{ duration: 0.35, ease: EASE_OUT }} />}
              <span className="relative">{label as string}</span>
            </button>
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={String(exact)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE_OUT }}>
            <p className="font-mono text-sm text-ink-2">{exact ? '10 + 20 (paise, as integers)' : '0.10 + 0.20 (rupees, as floats)'}</p>
            <p className={cn('mt-2 text-[1.9rem] leading-tight font-medium tracking-[-0.03em] tabular sm:text-[2.6rem]', exact ? 'text-ink' : 'text-rose-600')}>
              {exact ? '= 30 paise = ₹0.30' : `= ${0.1 + 0.2}`}
            </p>
            <p className="mt-2 text-sm text-ink-2">{exact ? 'Exact, every time. Nothing rounds away between accounts.' : 'A fraction of a paisa appears from nowhere. Multiply by a million transactions.'}</p>
          </motion.div>
        </AnimatePresence>
      </Tile>
      <CardText title="Paise-exact money">Amounts are stored and moved as whole paise, never floating point, so every account reconciles to the last paisa.</CardText>
    </div>
  )
}

export function Bento() {
  return (
    <LightBand id="features">
      <SectionHead eyebrow="Built for the handover" title="The moment money changes hands, handled with care.">
        Three things decide whether a freelance payment feels safe: a deadline that cannot be dodged, proof that cannot be swapped, and a receipt that holds up.
      </SectionHead>
      <div className="mt-16 grid gap-x-8 gap-y-14 lg:grid-cols-3">
        <Reveal className="lg:col-span-2">
          <ReviewWindowCard />
        </Reveal>
        <Reveal i={1}>
          <HashCard />
        </Reveal>
        <Reveal>
          <ReceiptCard />
        </Reveal>
        <Reveal i={1} className="lg:col-span-2">
          <PaiseCard />
        </Reveal>
      </div>
    </LightBand>
  )
}
