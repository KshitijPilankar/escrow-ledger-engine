import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { EASE_OUT } from '../site-config'
import { DarkBand, Reveal } from '../parts'

/** Soft-lit "sculpted" surface: a lit top-left, falling into shadow. */
const SCULPT = 'radial-gradient(120% 120% at 28% 18%, #ffffff 0%, #e4e4ec 30%, #a5a5b8 70%, #6f6f86 100%)'
const SCULPT_DIM = 'radial-gradient(120% 120% at 28% 18%, #4a4a62 0%, #34344a 55%, #26263a 100%)'

function RaceVisual() {
  const reduce = useReducedMotion()
  const dots = Array.from({ length: 50 }, (_, i) => {
    const a = (i / 50) * Math.PI * 2
    const r = 34 + (i % 5) * 7
    return { x: Math.cos(a) * r, y: Math.sin(a) * r }
  })
  return (
    <div className="relative grid h-full place-items-center">
      <div className="relative size-48">
        {dots.map((d, i) => (
          <motion.span
            key={i}
            className="absolute top-1/2 left-1/2 size-2.5 rounded-full"
            style={{ background: SCULPT_DIM, marginLeft: -5, marginTop: -5 }}
            initial={{ x: d.x * 1.6, y: d.y * 1.6, opacity: 0 }}
            whileInView={{ x: reduce ? d.x : [d.x * 1.6, d.x, 0], y: reduce ? d.y : [d.y * 1.6, d.y, 0], opacity: reduce ? 0.8 : [0, 0.9, 0] }}
            viewport={{ once: true }}
            transition={{ duration: 2.4, delay: i * 0.012, ease: EASE_OUT }}
          />
        ))}
        <motion.span
          className="absolute top-1/2 left-1/2 h-24 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_60px_8px_rgba(237,237,243,0.25)]"
          style={{ background: SCULPT }}
          initial={{ scale: 0.2, opacity: 0 }}
          whileInView={{ scale: 1, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ delay: reduce ? 0 : 1.9, duration: 0.9, ease: EASE_OUT }}
        />
      </div>
    </div>
  )
}

function BalanceVisual() {
  return (
    <div className="relative grid h-full place-items-center">
      <div className="relative flex h-56 w-48 items-center justify-center gap-6">
        <div className="absolute inset-x-0 top-1/2 h-px bg-white/25" />
        <div className="relative self-start">
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 text-xs text-mist-2">Out</span>
          <motion.span
            className="block w-14 rounded-[28px] shadow-[0_0_40px_4px_rgba(237,237,243,0.18)]"
            style={{ background: SCULPT }}
            initial={{ height: 0 }}
            whileInView={{ height: 112 }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
          />
        </div>
        <div className="relative flex h-full flex-col justify-end self-end">
          <motion.span
            className="block w-14 rounded-[28px]"
            style={{ background: SCULPT_DIM }}
            initial={{ height: 0 }}
            whileInView={{ height: 112 }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, delay: 0.15, ease: EASE_OUT }}
          />
          <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-xs text-mist-2">In</span>
        </div>
      </div>
    </div>
  )
}

function ReplayVisual() {
  return (
    <div className="grid h-full content-center gap-5 px-8">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="relative h-14 rounded-full"
          style={{ background: i === 0 ? SCULPT : SCULPT_DIM }}
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: i === 0 ? 1 : 0.7, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2 + i * 0.25, duration: 0.8, ease: EASE_OUT }}
        >
          <span
            className="absolute top-1/2 size-11 -translate-y-1/2 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
            style={{ background: i === 0 ? 'radial-gradient(circle at 30% 25%, #fff, #b9b9c9 70%)' : 'radial-gradient(circle at 30% 25%, #6a6a84, #2c2c40 80%)', left: i === 0 ? 'calc(100% - 50px)' : 6 }}
          />
          <span className={i === 0 ? 'absolute top-1/2 left-5 -translate-y-1/2 text-xs text-obsidian/70' : 'absolute top-1/2 right-5 -translate-y-1/2 text-xs text-mist-3'}>
            {i === 0 ? 'Paid once' : 'Ignored'}
          </span>
        </motion.div>
      ))}
    </div>
  )
}

const CARDS = [
  { big: '50 → 1', title: 'Fifty clicks, one payout', body: 'Approve once or click fifty times, the money is released exactly once. Duplicate approvals are ignored.', Visual: RaceVisual },
  { big: '= 0', title: 'Books that always balance', body: 'Every rupee that leaves one account arrives in another. You can check the totals yourself at any time.', Visual: BalanceVisual },
  { big: '1×', title: 'Retries never double-charge', body: 'If your connection drops and the app tries again, you get the first answer back. No second payment.', Visual: ReplayVisual },
]

export function SecurityBand() {
  return (
    <DarkBand id="security">
      <div className="border-t border-white/12 pt-10">
        <Reveal>
          <h2 className="display max-w-3xl text-[2rem] text-mist sm:text-[2.75rem]">Every rupee accounted for.</h2>
        </Reveal>
      </div>
      <div className="mt-14 grid gap-8 md:grid-cols-3">
        {CARDS.map(({ big, title, body, Visual }, i) => (
          <Reveal key={big} i={i} className="flex flex-col overflow-hidden rounded-xl bg-obsidian-3">
            <div className="relative aspect-[4/5] overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_0%,rgba(255,255,255,0.06),transparent_70%)]" aria-hidden />
              <p className="absolute top-5 left-6 text-[2.2rem] font-medium tracking-[-0.04em] text-mist tabular">{big}</p>
              <div className="absolute inset-0 pt-16">
                <Visual />
              </div>
            </div>
            <div className="flex-1 border-t border-white/8 p-6">
              <h3 className="text-lg font-medium text-mist">{title}</h3>
              <p className="mt-1.5 text-[16px] leading-relaxed text-mist-2">{body}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <Reveal className="mt-14">
        <Link to="/security" className="inline-flex min-h-11 items-center text-[17px] text-mist transition-opacity hover:opacity-70">
          <span className="inline-flex items-center gap-2 border-b border-mist/60 pb-0.5">
            See how your money is protected <ArrowRight className="size-4" aria-hidden />
          </span>
        </Link>
      </Reveal>
    </DarkBand>
  )
}
