import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, CheckCircle2, Lock, RotateCcw, Zap } from 'lucide-react'
import { cn } from 'cn'
import { formatInr } from '@/lib/api'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { MoneyRows, type MoneyRow } from './MoneyRows'
import { DarkBand, LightBand, PageHero, Reveal, SectionHead } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

/* ------------------------------------------------------------ duplicates */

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
        <p className="text-sm text-ink-2">50 clicks on one {formatInr(3_500_000)} approval, at once</p>
        <button type="button" onClick={fire} className="inline-flex h-9 items-center gap-2 rounded-full bg-ink px-4 text-sm text-alabaster outline-none hover:bg-black focus-visible:ring-3 focus-visible:ring-ring/50">
          {run ? <RotateCcw className="size-4" aria-hidden /> : <Zap className="size-4" aria-hidden />}
          {run ? 'Try again' : 'Click 50 times'}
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
              ['1', 'payment made'],
              ['49', 'told it is already paid'],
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
      <p className="mt-4 text-xs text-ink-2">Illustration of how duplicate approvals are handled.</p>
    </div>
  )
}

const STEPS = [
  { title: 'The first click wins.', body: 'The moment an approval arrives, the milestone is reserved for it and nothing else can touch that money.' },
  { title: 'The rest wait.', body: 'A double click, a second tab or a slow connection all line up behind it.' },
  { title: 'Everyone gets the same answer.', body: 'The waiting requests are told the milestone is already paid, and no second payment is made.' },
]

function Duplicates() {
  return (
    <LightBand id="duplicates">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 lg:grid-cols-2 lg:gap-20">
        <div>
          <SectionHead title="One milestone, one payment, however many clicks." />
          <ol className="mt-8 border-t border-ink/10">
            {STEPS.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[2rem_minmax(0,1fr)] border-b border-ink/10 py-5">
                <span className="text-[17px] text-ink-2 tabular">{i + 1}</span>
                <div>
                  <p className="text-[17px] font-medium text-ink">{s.title}</p>
                  <p className="mt-1 text-[16px] leading-relaxed text-ink-2">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <Reveal i={1}>
          <RaceDemo />
        </Reveal>
      </div>
    </LightBand>
  )
}

/* ------------------------------------------------------------ ledger */

const ENTRIES: readonly MoneyRow[] = [
  { action: 'Locked', milestone: 'Logo & identity', from: 'Gateway', to: 'Escrow', paise: 3_500_000 },
  { action: 'Locked', milestone: 'Brand guidelines', from: 'Gateway', to: 'Escrow', paise: 2_000_000 },
  { action: 'Released', milestone: 'Logo & identity', from: 'Escrow', to: 'Priya’s wallet', paise: 3_500_000 },
  { action: 'Refunded', milestone: 'Brand guidelines', from: 'Escrow', to: 'Aarav’s wallet', paise: 2_000_000 },
]

function Ledger() {
  const [n, setN] = useState(2)
  const shown = ENTRIES.slice(0, n)
  const total = shown.reduce((s, e) => s + e.paise, 0)
  return (
    <DarkBand id="ledger">
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-20">
        <SectionHead dark title="What goes out always equals what comes in.">
          Every rupee that leaves one account arrives in another. Records are never edited, so the full path of your money stays visible from the day it is locked.
        </SectionHead>
        <Reveal i={1} className="rounded-xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <MoneyRows rows={shown} />
          <div className="mt-1 grid grid-cols-2 gap-3 border-t border-white/15 pt-4 text-sm sm:grid-cols-3">
            <div>
              <p className="text-xs text-mist-3">Total out</p>
              <p className="tabular">{formatInr(total)}</p>
            </div>
            <div>
              <p className="text-xs text-mist-3">Total in</p>
              <p className="tabular">{formatInr(total)}</p>
            </div>
            <p className="col-span-2 flex items-center gap-1.5 self-end text-emerald-300 sm:col-span-1 sm:justify-self-end">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Books balanced
            </p>
          </div>
          <div className="mt-5 flex gap-2">
            <button type="button" disabled={n >= ENTRIES.length} onClick={() => setN((x) => x + 1)} className="inline-flex h-9 items-center rounded-full bg-mist px-4 text-sm text-obsidian outline-none hover:bg-white focus-visible:ring-3 focus-visible:ring-ring/60 disabled:opacity-40">
              Show next payment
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

/* ------------------------------------------------------------ retries */

const OUTCOMES = [
  { when: 'You approve a milestone', outcome: 'Paid ₹35,000', tone: 'text-emerald-700', note: 'The money moves once and the answer is remembered.' },
  { when: 'Your connection drops and the app tries again', outcome: 'Same request again: nothing moves', tone: 'text-ink', note: 'You see the first answer again, not a second payment.' },
  { when: 'Something else arrives posing as that request', outcome: 'Different request: refused', tone: 'text-rose-600', note: 'An approval for one milestone can never be reused to pay another.' },
]

function Retries() {
  return (
    <LightBand id="retries">
      <SectionHead title="Trying again never pays twice.">If a page freezes while you are approving, it is safe to press the button again.</SectionHead>
      <div className="mt-12 grid gap-4 lg:grid-cols-3">
        {OUTCOMES.map((x, i) => (
          <Reveal key={x.outcome} i={i} className="flex flex-col rounded-xl bg-white p-6 ring-1 ring-ink/8">
            <p className="text-sm text-ink-2">{x.when}</p>
            <p className={cn('mt-5 text-lg font-medium tracking-[-0.01em]', x.tone)}>{x.outcome}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{x.note}</p>
          </Reveal>
        ))}
      </div>
    </LightBand>
  )
}

/* ------------------------------------------------------------ audit */

const AUDIT = [
  ['10:02', 'Aarav Mehta', 'Locked funds in escrow', 'Pending → Funded'],
  ['14:47', 'Priya Nair', 'Uploaded a deliverable', 'Funded → Submitted'],
  ['09:15', 'Aarav Mehta', 'Opened a dispute', 'Submitted → Disputed'],
  ['11:30', 'Rohan Kulkarni', 'Decided the dispute', 'Disputed → Released'],
]

function Audit() {
  return (
    <DarkBand id="audit">
      <div className="grid gap-14 lg:grid-cols-2 lg:gap-20">
        <SectionHead dark title="Every change is recorded with who and when.">
          If there is ever a question about what happened, the client and the freelancer see the same history.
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
                <p className="text-[13px] text-mist-3">{move}</p>
              </motion.li>
            ))}
          </ol>
        </Reveal>
      </div>
    </DarkBand>
  )
}

/* ------------------------------------------------------------ for engineers */

const ENGINEERING = [
  {
    title: 'Row-level locking',
    body: 'Every money action runs in one transaction that locks the milestone row first, then the accounts it touches in ascending id order. The fixed order keeps two transfers from deadlocking each other; if the database still reports a deadlock or a lock timeout, the whole transaction is retried. A test fires 50 parallel approvals at one milestone and expects 1 success and 49 conflicts.',
    code: `SELECT … FROM milestones WHERE id = ? FOR UPDATE;
SELECT … FROM accounts WHERE id = ? FOR UPDATE;  -- lowest id first`,
  },
  {
    title: 'Idempotency',
    body: 'Each money request carries an Idempotency-Key header scoped to the signed-in user. The server stores the key, a fingerprint of the request and the response. The same key and body replays the stored response; the same key with a different request is refused with 409.',
  },
  {
    title: 'Double-entry ledger',
    body: 'Amounts are whole paise, never floating point. Each transaction writes one debit and one credit of the same amount. The Ledger Inspector looks for any transaction that does not net to zero and any account whose stored balance disagrees with its entries.',
  },
  {
    title: 'Audit aspect',
    body: 'An aspect around the service methods records the actor, the entity and the from and to states in the same transaction as the change. If the action rolls back, so does its audit row.',
  },
]

function Engineers() {
  return (
    <div id="engineers" className="mt-16 scroll-mt-24">
      <Accordion type="single" collapsible className="border-y border-ink/10">
        <AccordionItem value="engineers">
          <AccordionTrigger className="py-6 text-lg font-medium text-ink hover:no-underline">Under the hood (for engineers)</AccordionTrigger>
          <AccordionContent className="pb-8">
            <dl className="grid grid-cols-[minmax(0,1fr)] gap-8 pt-2 lg:grid-cols-2 lg:gap-x-16">
              {ENGINEERING.map((e) => (
                <div key={e.title}>
                  <dt className="text-[17px] font-medium text-ink">{e.title}</dt>
                  <dd className="mt-2 max-w-[65ch] text-[15px] leading-relaxed text-ink-2">
                    {e.body}
                    {e.code && <pre className="mt-4 overflow-x-auto rounded-lg bg-obsidian p-4 font-mono text-[12.5px] leading-relaxed text-mist-2">{e.code}</pre>}
                  </dd>
                </div>
              ))}
            </dl>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}

function Verify() {
  return (
    <LightBand>
      <div className="grid gap-10 rounded-xl bg-alabaster-2 p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-end">
        <div>
          <h2 className="display text-[2rem] text-ink sm:text-[2.75rem]">See the books balance for yourself.</h2>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-ink-2">
            The Ledger Inspector shows every account, where each rupee came from and the full history of changes. Payments are simulated; no real money moves.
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
      <Engineers />
    </LightBand>
  )
}

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Security"
        title="How your money stays safe."
        actions={
          <>
            <PillLink to="/inspector" size="lg">
              Open the inspector
            </PillLink>
            <PillLink to="/how-it-works" tone="glass" size="lg">
              How escrow works
            </PillLink>
          </>
        }
      >
        Each payment happens once, every rupee can be traced, and nobody can change the record afterwards.
      </PageHero>
      <Duplicates />
      <Ledger />
      <Retries />
      <Audit />
      <Verify />
    </>
  )
}
