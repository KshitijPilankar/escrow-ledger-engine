import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BadgeCheck, CheckCircle2, FileText, Printer, Timer } from 'lucide-react'
import { cn } from 'cn'
import { Slider } from '@/components/ui/slider'
import { formatInr } from '@/lib/api'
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
      <Tile className="flex min-h-[264px] flex-col justify-between p-6 sm:p-8">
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
          <div className="mt-3 flex justify-between gap-3 text-xs text-ink-2 tabular">
            <span>Delivered</span>
            <span>{released ? 'Window closed' : `${hours} h since delivery`}</span>
            <span>72 h</span>
          </div>
          <p className="mt-2 text-center text-xs text-ink-2">Drag to move time forward</p>
        </div>
      </Tile>
      <CardText title="Review windows that end on time">Silence is not a way to avoid paying. When the window closes, the payment releases automatically and both sides can see it happened.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ proof of delivery */

function ProofCard() {
  return (
    <div>
      <Tile className="grid min-h-[264px] place-items-center p-6">
        <div className="w-full max-w-[290px] rounded-lg bg-white p-5 shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent">
              <FileText className="size-5 text-primary" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-ink">brand-identity-v2.zip</p>
              <p className="text-xs text-ink-2">Uploaded Mon, 10:12 am</p>
            </div>
          </div>
          <p className="mt-5 flex items-center gap-2 border-t border-ink/10 pt-4 text-[13px] font-medium whitespace-nowrap text-emerald-700">
            <BadgeCheck className="size-4 shrink-0" aria-hidden /> Verified · unchanged since upload
          </p>
        </div>
      </Tile>
      <CardText title="Proof of delivery">Every upload is time-stamped and sealed. If there is a dispute, the arbitrator opens exactly the file that was delivered.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ receipt */

function ReceiptCard() {
  return (
    <div>
      <Tile className="grid min-h-[264px] place-items-center p-6">
        <motion.div whileHover={{ y: -6, rotate: -1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className="w-full max-w-[250px] rounded-lg bg-white p-5 shadow-[0_24px_48px_-24px_rgba(42,41,36,0.35)]">
          <div className="flex items-center justify-between">
            <p className="text-xs tracking-[0.14em] text-ink-2 uppercase">Escrow receipt</p>
            <Printer className="size-3.5 text-ink-2" aria-hidden />
          </div>
          <p className="mt-4 text-sm text-ink-2">Released to Priya Nair</p>
          <p className="text-2xl font-medium tracking-[-0.02em] text-ink tabular">{formatInr(3_500_000)}</p>
          <div className="mt-4 space-y-1.5 border-t border-dashed border-ink/15 pt-3 text-xs text-ink-2">
            <p className="flex justify-between">
              <span>Milestone</span>
              <span className="text-ink">Logo &amp; identity</span>
            </p>
            <p className="flex justify-between">
              <span>Fee</span>
              <span className="text-ink tabular">₹0.00</span>
            </p>
            <p className="flex justify-between">
              <span>Status</span>
              <span className="text-emerald-700">Receipt ready</span>
            </p>
          </div>
        </motion.div>
      </Tile>
      <CardText title="Instant INR receipts">Every release and refund comes with a certificate you can print or save, laid out like a bank statement.</CardText>
    </div>
  )
}

/* ------------------------------------------------------------ exact amounts */

/** ₹10,000 does not divide by three; the parts still add up to it. */
const SPLIT = [333_333, 333_333, 333_334]

function ExactCard() {
  return (
    <div>
      <Tile className="flex min-h-[264px] flex-col justify-center gap-6 p-6 sm:p-8">
        <p className="text-sm text-ink-2">{formatInr(SPLIT.reduce((s, p) => s + p, 0))} split across three milestones</p>
        <ul className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          {SPLIT.map((paise, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 rounded-lg bg-white px-4 py-3 sm:block">
              <span className="text-xs text-ink-2">Milestone {i + 1}</span>
              <span className="block text-lg font-medium tracking-[-0.02em] text-ink tabular sm:mt-1 sm:text-xl">{formatInr(paise)}</span>
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-ink/10 pt-4">
          <span className="text-sm text-ink-2">Adds up to</span>
          <span className="flex items-center gap-2 text-xl font-medium tracking-[-0.02em] text-ink tabular">
            <CheckCircle2 className="size-4 text-emerald-700" aria-hidden /> {formatInr(SPLIT.reduce((s, p) => s + p, 0))}
          </span>
        </p>
      </Tile>
      <CardText title="Exact to the paisa">Nothing is rounded away between accounts. What the client locks is what the freelancer receives.</CardText>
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
          <ProofCard />
        </Reveal>
        <Reveal>
          <ReceiptCard />
        </Reveal>
        <Reveal i={1} className="lg:col-span-2">
          <ExactCard />
        </Reveal>
      </div>
    </LightBand>
  )
}
