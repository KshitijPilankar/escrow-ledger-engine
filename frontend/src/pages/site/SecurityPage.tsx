import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Lock, RotateCcw, Zap } from 'lucide-react'
import { cn } from 'cn'
import { formatInr } from '@/lib/api'
import { DarkBand, LightBand, PageHero, Reveal, SectionHead } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-xl bg-obsidian p-5 font-mono text-[12.5px] leading-relaxed text-mist-2">{children}</pre>
}

/* ------------------------------------------------------------ locking */

function RaceDemo() {
  const reduce = useReducedMotion()
  const [run, setRun] = useState(0)
  const [done, setDone] = useState(false)
  const fire = () => {
    setDone(false)
    setRun((r) => r + 1)
    window.setTimeout(() => setDone(true), reduce ? 50 : 1900)
  }
  return (
    <div className="rounded-xl bg-white p-6 ring-1 ring-ink/8 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">50 approvals of one {formatInr(3_500_000)} milestone, at once</p>
        <button type="button" onClick={fire} className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-sm text-alabaster outline-none hover:bg-black focus-visible:ring-3 focus-visible:ring-ring/50">
          {run ? <RotateCcw className="size-4" aria-hidden /> : <Zap className="size-4" aria-hidden />}
          {run ? 'Fire again' : 'Fire 50 requests'}
        </button>
      </div>
      <div className="relative mt-6 h-48 overflow-hidden rounded-lg bg-alabaster" aria-hidden>
        <div className="absolute top-1/2 left-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink text-alabaster">
          <Lock className="size-5" />
        </div>
        {run > 0 &&
          Array.from({ length: 50 }, (_, i) => {
            const row = i % 10
            const col = Math.floor(i / 10)
            const winner = i === 17
            const x0 = `${4 + col * 3}%`
            const y0 = `${8 + row * 9}%`
            return (
              <motion.span
                key={`${run}-${i}`}
                className={cn('absolute size-2 rounded-full', winner ? 'bg-emerald-500' : 'bg-ink/40')}
                initial={{ left: x0, top: y0, opacity: 1 }}
                animate={{ left: winner ? [x0, '50%', '88%'] : [x0, '44%', x0], top: winner ? [y0, '50%', '50%'] : [y0, '50%', y0], opacity: winner ? 1 : [1, 1, 0.3] }}
                transition={{ duration: reduce ? 0 : 1.6, delay: reduce ? 0 : i * 0.006, ease: EASE_OUT, times: [0, 0.55, 1] }}
              />
            )
          })}
        {run > 0 && <span className="absolute top-[58%] right-3 text-xs text-emerald-700">Wallet</span>}
      </div>
      <AnimatePresence>
        {done && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-5 grid grid-cols-3 gap-3 text-center">
            {[
              ['1', 'released'],
              ['49', 'refused: already released'],
              ['₹0.00', 'paid twice'],
            ].map(([n, l]) => (
              <div key={l} className="rounded-lg bg-alabaster p-3">
                <p className="text-2xl font-medium tracking-[-0.03em] text-ink tabular">{n}</p>
                <p className="text-xs text-ink-2">{l}</p>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <p className="mt-4 text-xs text-ink-2">An illustration of the behaviour the backend’s concurrency stress test proves on every build.</p>
    </div>
  )
}

function Locking() {
  return (
    <LightBand id="locking">
      <div className="grid items-start gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <SectionHead eyebrow="01 · Row-level locking" title="One milestone, one decision, no matter how many clicks.">
            Every money action first locks the milestone row, then the accounts it touches, in strict ascending id order. Two requests can never interleave, and the fixed
            order means two transfers cannot deadlock each other. If the database still reports a deadlock, an aspect retries the whole transaction.
          </SectionHead>
          <Reveal className="mt-8">
            <Code>{`SELECT id, status FROM milestones
 WHERE id = ? FOR UPDATE;

SELECT id, balance_paise FROM accounts
 WHERE id IN (?, ?)
 ORDER BY id ASC FOR UPDATE;`}</Code>
          </Reveal>
        </div>
        <Reveal i={1}>
          <RaceDemo />
        </Reveal>
      </div>
    </LightBand>
  )
}

/* ------------------------------------------------------------ ledger */

const ENTRIES = [
  { type: 'FUND', debit: 'Gateway', credit: 'Escrow · M-31', a: 3_500_000 },
  { type: 'FUND', debit: 'Gateway', credit: 'Escrow · M-32', a: 2_000_000 },
  { type: 'RELEASE', debit: 'Escrow · M-31', credit: 'Wallet · Priya', a: 3_500_000 },
  { type: 'REFUND', debit: 'Escrow · M-32', credit: 'Wallet · Aarav', a: 2_000_000 },
]

function Ledger() {
  const [n, setN] = useState(2)
  const shown = ENTRIES.slice(0, n)
  const debits = shown.reduce((s, e) => s + e.a, 0)
  return (
    <DarkBand id="ledger">
      <div className="grid items-start gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <SectionHead dark eyebrow="02 · Double-entry ledger" title="Debits equal credits. Always. Checked live.">
          Every transaction writes exactly one debit and one credit of the same amount, in whole paise. Balances are never edited: they are the sum of entries. The health check
          looks for any transaction that does not net to zero and any account whose stored balance disagrees with its entries.
        </SectionHead>
        <Reveal i={1} className="rounded-xl border border-white/10 bg-white/[0.03] p-6">
          <div className="grid grid-cols-[76px_1fr_1fr_auto] gap-3 px-1 pb-2 text-[11px] text-mist-3">
            <span>Type</span>
            <span>Debit</span>
            <span>Credit</span>
            <span className="text-right">Amount</span>
          </div>
          <ul>
            <AnimatePresence initial={false}>
              {shown.map((e, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  className="grid grid-cols-[76px_1fr_1fr_auto] items-center gap-3 border-t border-white/8 px-1 py-2.5 text-[13px]"
                >
                  <span className="text-[11px] text-mist-3">{e.type}</span>
                  <span className="truncate text-rose-200/90">−{e.debit}</span>
                  <span className="truncate text-emerald-200/90">+{e.credit}</span>
                  <span className="text-right tabular">{formatInr(e.a)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <div className="mt-3 grid grid-cols-3 gap-3 border-t border-white/15 pt-4 text-sm">
            <div>
              <p className="text-xs text-mist-3">Σ debits</p>
              <p className="tabular">{formatInr(debits)}</p>
            </div>
            <div>
              <p className="text-xs text-mist-3">Σ credits</p>
              <p className="tabular">{formatInr(debits)}</p>
            </div>
            <div>
              <p className="text-xs text-mist-3">Difference</p>
              <p className="flex items-center gap-1 text-emerald-300 tabular">
                <CheckCircle2 className="size-3.5" aria-hidden /> ₹0.00
              </p>
            </div>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" disabled={n >= ENTRIES.length} onClick={() => setN((x) => x + 1)} className="inline-flex h-9 items-center rounded-full bg-mist px-4 text-sm text-obsidian outline-none hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-40">
              Post next entry
            </button>
            <button type="button" onClick={() => setN(1)} className="inline-flex h-9 items-center rounded-full border border-white/15 px-4 text-sm outline-none hover:bg-white/10 focus-visible:ring-3 focus-visible:ring-ring/60">
              Reset
            </button>
          </div>
        </Reveal>
      </div>
    </DarkBand>
  )
}

/* ------------------------------------------------------------ idempotency */

const IDEM = [
  { req: 'POST /milestones/31/approve', key: '7c1e…a90b', outcome: '200 · Released ₹35,000', tone: 'ok', note: 'First time this key is seen: the action runs and the response is stored.' },
  { req: 'POST /milestones/31/approve', key: '7c1e…a90b', outcome: '200 · Same response, replayed', tone: 'replay', note: 'Network retry with the same key and body: the stored response comes back, nothing moves.' },
  { req: 'POST /milestones/32/approve', key: '7c1e…a90b', outcome: '409 · IDEMPOTENCY_CONFLICT', tone: 'bad', note: 'Same key, different request: refused, so a key can never be recycled by mistake.' },
]

function Idempotency() {
  return (
    <LightBand id="idempotency">
      <SectionHead eyebrow="03 · Idempotency keys" title="A retry is a question, not a second payment.">
        The app sends an Idempotency-Key header with every money action, scoped to the signed-in user. The server remembers the key, the request and the response.
      </SectionHead>
      <div className="mt-12 grid gap-4 lg:grid-cols-3">
        {IDEM.map((x, i) => (
          <Reveal key={i} i={i} className="flex flex-col rounded-xl bg-white p-6 ring-1 ring-ink/8">
            <p className="font-mono text-xs text-ink-2">{x.req}</p>
            <p className="mt-1 font-mono text-xs text-ink-2">Idempotency-Key: {x.key}</p>
            <p className={cn('mt-6 text-lg font-medium tracking-[-0.01em]', x.tone === 'ok' ? 'text-ink' : x.tone === 'replay' ? 'text-primary' : 'text-rose-600')}>{x.outcome}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{x.note}</p>
          </Reveal>
        ))}
      </div>
    </LightBand>
  )
}

/* ------------------------------------------------------------ audit */

const AUDIT = [
  ['10:02', 'Aarav Mehta', 'Locked funds in escrow', 'PENDING_FUNDING → FUNDED'],
  ['14:47', 'Priya Nair', 'Uploaded a deliverable', 'FUNDED → SUBMITTED'],
  ['09:15', 'Aarav Mehta', 'Opened a dispute', 'SUBMITTED → DISPUTED'],
  ['11:30', 'Rohan Kulkarni', 'Decided the dispute', 'DISPUTED → RELEASED'],
]

function Audit() {
  return (
    <DarkBand id="audit">
      <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
        <SectionHead dark eyebrow="04 · Audit trail" title="Every state change, with who and when.">
          An aspect wraps each service action and records the actor, the entity and the from and to states in the same transaction. If the action rolls back, so does its
          audit row. The inspector streams it every three seconds.
        </SectionHead>
        <Reveal i={1}>
          <ol className="relative border-l border-white/15 pl-6">
            {AUDIT.map(([t, who, what, move], i) => (
              <motion.li key={i} initial={{ opacity: 0, x: 10 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12, ease: EASE_OUT, duration: 0.6 }} className="relative pb-8 last:pb-0">
                <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full bg-mist ring-4 ring-obsidian" />
                <p className="text-xs text-mist-3 tabular">{t}</p>
                <p className="mt-1 text-[16px] text-mist">
                  {who} · {what}
                </p>
                <p className="font-mono text-xs text-mist-3">{move}</p>
              </motion.li>
            ))}
          </ol>
        </Reveal>
      </div>
    </DarkBand>
  )
}

function Verify() {
  return (
    <LightBand>
      <div className="grid gap-10 rounded-xl bg-alabaster-2 p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-end">
        <div>
          <p className="eyebrow text-ink-2">Don’t take our word for it</p>
          <h2 className="display mt-4 text-[2rem] text-ink sm:text-[2.75rem]">Open the Ledger Inspector and watch the books balance.</h2>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
            See every account, the money trail behind each balance, the live audit trail, and, as an admin, fire ten concurrent approvals at one milestone. Payments in this build go
            through a simulated gateway; no real money moves.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 lg:justify-end">
          <PillLink to="/inspector" size="lg">
            Open the inspector <ArrowRight className="size-4" aria-hidden />
          </PillLink>
          <PillLink to="/how-it-works" tone="outline" size="lg">
            How escrow works
          </PillLink>
        </div>
      </div>
    </LightBand>
  )
}

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security & architecture"
        title="The engineering behind every rupee."
        actions={
          <>
            <PillLink to="/inspector" size="lg">
              Open the inspector
            </PillLink>
            <PillLink href="#locking" tone="glass" size="lg">
              Read the architecture
            </PillLink>
          </>
        }
      >
        Row locks, a double-entry ledger, idempotency keys and an audit trail. Four simple ideas that together make money impossible to lose, duplicate or move silently.
      </PageHero>
      <Locking />
      <Ledger />
      <Idempotency />
      <Audit />
      <Verify />
    </>
  )
}
