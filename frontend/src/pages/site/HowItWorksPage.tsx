import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Briefcase, Check, FileCheck2, Gavel, Lock, ShieldCheck, Unlock, UserRound } from 'lucide-react'
import { cn } from 'cn'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { EscrowSimulator } from './EscrowSimulator'
import { DarkBand, LightBand, PageHero, Reveal, SectionHead } from './parts'
import { EASE_OUT } from './site-config'
import { PillLink } from './SiteLayout'

const STEPS = [
  { icon: Lock, title: 'Lock', body: 'The client funds a milestone. The money leaves the payment gateway and lands in an escrow account that belongs to that milestone alone.' },
  { icon: FileCheck2, title: 'Deliver', body: 'The freelancer uploads the work. It is time-stamped and sealed, and a 72-hour review window starts for the client.' },
  { icon: Unlock, title: 'Release', body: 'The client approves and the escrow pays the freelancer’s wallet. If the client stays silent, it releases when the window closes.' },
]

function SimulatorSection() {
  return (
    <LightBand id="simulator">
      <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:gap-20">
        <div>
          <SectionHead eyebrow="Live escrow simulator" title="Watch one milestone move, rupee by rupee.">
            Click through the three steps. The beam shows where the money is, and the record below shows what left and what arrived.
          </SectionHead>
          <ol className="mt-10 border-t border-ink/10">
            {STEPS.map((s, i) => (
              <Reveal key={s.title} i={i}>
                <li className="flex gap-4 border-b border-ink/10 py-5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-ink ring-1 ring-ink/10">
                    <s.icon className="size-4" aria-hidden />
                  </span>
                  <div>
                    <p className="text-[17px] font-medium text-ink">
                      {i + 1}. {s.title}
                    </p>
                    <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{s.body}</p>
                  </div>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
        <Reveal i={1}>
          <EscrowSimulator />
        </Reveal>
      </div>
    </LightBand>
  )
}

/* ------------------------------------------------------------ lifecycle */

const STATES = [
  { key: 'PENDING_FUNDING', label: 'Pending funding', who: 'Client', body: 'The milestone exists with an amount and a due date. No money has moved yet, so it can still be cancelled at no cost.' },
  { key: 'FUNDED', label: 'Funded', who: 'Client → Escrow', body: 'The amount is locked in the milestone’s escrow account. The freelancer can start. 48 hours after the due date, if nothing arrives, the client may reclaim.' },
  { key: 'SUBMITTED', label: 'Submitted', who: 'Freelancer', body: 'The work is uploaded, time-stamped and sealed. The review window starts. The client may approve, or request changes up to twice.' },
  { key: 'RELEASED', label: 'Released', who: 'Escrow → Freelancer', body: 'Approved, or the window closed in silence. The escrow pays the freelancer’s wallet and a receipt is issued. This cannot be reversed.' },
]
const BRANCHES = [
  { key: 'DISPUTED', label: 'Disputed', from: 'Funded or Submitted', body: 'Either party raised a dispute. The money stays locked until a neutral arbitrator releases it or refunds it.' },
  { key: 'REFUNDED', label: 'Refunded', from: 'Funded or Disputed', body: 'The client reclaimed after the grace period, or the arbitrator refunded. The escrow pays the client’s wallet back.' },
  { key: 'CANCELLED', label: 'Cancelled', from: 'Pending funding', body: 'Removed before any money moved. Nothing to refund.' },
]

/** On phones the explanation opens inside the tapped card; wider screens show it below the cards. */
function StateNote({ open, body }: { open: boolean; body: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.span initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE_OUT }} className="block overflow-hidden sm:hidden">
          <span className="block pt-3 text-[15px] leading-relaxed text-mist-2">{body}</span>
        </motion.span>
      )}
    </AnimatePresence>
  )
}

function Lifecycle() {
  const [sel, setSel] = useState<string>('FUNDED')
  const all = [...STATES, ...BRANCHES]
  const current = all.find((s) => s.key === sel)!
  return (
    <DarkBand id="lifecycle">
      <SectionHead dark eyebrow="The lifecycle" title="Seven states. The server decides every move.">
        The interface only shows what the server allows next. Tap a state to see who moves it and what the money is doing.
      </SectionHead>
      <div className="mt-14 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {STATES.map((s, i) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSel(s.key)}
            aria-pressed={sel === s.key}
            className={cn(
              'relative rounded-xl border p-5 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
              sel === s.key ? 'border-white/30 bg-white/[0.08]' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.06]',
            )}
          >
            <span className="text-xs text-mist-3 tabular">0{i + 1}</span>
            <p className="mt-2 text-lg font-medium text-mist sm:mt-6">{s.label}</p>
            <p className="text-sm text-mist-2">{s.who}</p>
            <StateNote open={sel === s.key} body={s.body} />
            {i < STATES.length - 1 && <ArrowRight className="absolute top-1/2 -right-3 z-10 hidden size-5 -translate-y-1/2 text-mist-3 lg:block" aria-hidden />}
          </button>
        ))}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {BRANCHES.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={() => setSel(s.key)}
            aria-pressed={sel === s.key}
            className={cn(
              'rounded-xl border border-dashed p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
              sel === s.key ? 'border-amber-200/50 bg-amber-200/[0.06]' : 'border-white/15 hover:bg-white/[0.04]',
            )}
          >
            <p className="text-[15px] text-mist">{s.label}</p>
            <p className="mt-0.5 text-[13px] text-mist-2">branches from {s.from}</p>
            <StateNote open={sel === s.key} body={s.body} />
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={sel}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className="mt-8 hidden max-w-3xl border-l border-white/20 pl-5 sm:block"
          aria-live="polite"
        >
          <p className="text-lg font-medium text-mist">{current.label}</p>
          <p className="mt-1.5 text-[16px] leading-relaxed text-mist-2">{current.body}</p>
        </motion.div>
      </AnimatePresence>
    </DarkBand>
  )
}

/* ------------------------------------------------------------ roles */

const ROLES = [
  {
    key: 'client',
    label: 'Client',
    icon: Briefcase,
    does: ['Creates the contract with the freelancer’s email', 'Adds milestones with an amount and a due date', 'Locks each milestone before work starts', 'Approves, or asks for changes up to twice', 'Reclaims if nothing is delivered 48\u00a0h after the due date'],
    safe: ['Money moves only for delivered work', 'Every delivery is time-stamped and sealed', 'A neutral arbitrator if things go wrong'],
  },
  {
    key: 'freelancer',
    label: 'Freelancer',
    icon: UserRound,
    does: ['Accepts the contract', 'Starts only once a milestone shows Funded', 'Uploads the deliverable for review', 'Revises when changes are requested', 'Gets paid into the wallet on release'],
    safe: ['The money is visible before work starts', 'Silence releases payment automatically', 'Changes are capped at two rounds'],
  },
  {
    key: 'arbitrator',
    label: 'Arbitrator',
    icon: Gavel,
    does: ['Sees the queue of open disputes', 'Reads both sides and downloads the evidence', 'Confirms the file is the original', 'Releases to the freelancer or refunds the client', 'Leaves notes on the decision'],
    safe: ['Cannot see wallets or the ledger', 'Cannot move money except by deciding', 'Every decision lands in the audit trail'],
  },
  {
    key: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    does: ['Watches the books-balanced health check', 'Inspects every account and money trail', 'Reads the audit trail live'],
    safe: ['Cannot edit balances', 'Cannot approve on a client’s behalf', 'Sees everything, changes nothing silently'],
  },
] as const

function Roles() {
  const [role, setRole] = useState<(typeof ROLES)[number]['key']>('client')
  const r = ROLES.find((x) => x.key === role)!
  return (
    <LightBand id="roles">
      <SectionHead eyebrow="Role by role" title="Four seats at the table. Each one sees only its own controls." />
      <div className="mt-12 grid grid-cols-2 gap-1 rounded-2xl bg-alabaster-2 p-1 sm:inline-flex sm:rounded-full" role="tablist" aria-label="Roles">
        {ROLES.map((x) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={role === x.key}
            onClick={() => setRole(x.key)}
            className={cn('relative inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] sm:min-h-0 sm:rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50', role === x.key ? 'text-alabaster' : 'text-ink-2 hover:text-ink')}
          >
            {role === x.key && <motion.span layoutId="role-pill" className="absolute inset-0 rounded-xl bg-ink sm:rounded-full" transition={{ duration: 0.35, ease: EASE_OUT }} />}
            <x.icon className="relative size-4" aria-hidden />
            <span className="relative">{x.label}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={role}
          role="tabpanel"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]"
        >
          <div className="rounded-xl bg-white p-7 ring-1 ring-ink/5">
            <p className="text-sm text-ink-2">What the {r.label.toLowerCase()} does</p>
            <ol className="mt-4 space-y-3">
              {r.does.map((d, i) => (
                <li key={d} className="flex gap-3 text-[16px] text-ink">
                  <span className="w-5 shrink-0 text-sm text-ink-2 tabular">{i + 1}</span>
                  {d}
                </li>
              ))}
            </ol>
          </div>
          <div className="rounded-xl bg-obsidian p-7 text-mist">
            <p className="text-sm text-mist-3">What protects them</p>
            <ul className="mt-4 space-y-3">
              {r.safe.map((d) => (
                <li key={d} className="flex gap-3 text-[16px]">
                  <Check className="mt-1 size-4 shrink-0 text-emerald-300" aria-hidden />
                  {d}
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      </AnimatePresence>
    </LightBand>
  )
}

/* ------------------------------------------------------------ rules + faq */

const RULES = [
  ['72 h', 'Review window', 'Starts when work is delivered. Silence releases the payment.'],
  ['2', 'Change requests', 'Per milestone. After that, approve or raise a dispute.'],
  ['48 h', 'Reclaim grace', 'After the due date, if nothing was delivered.'],
  ['₹0', 'Commission', 'The freelancer receives 100% of every milestone.'],
]

function Rules() {
  return (
    <DarkBand>
      <div className="grid gap-px overflow-hidden rounded-xl bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
        {RULES.map(([big, title, body], i) => (
          <Reveal key={title} i={i} className="bg-obsidian p-7">
            <p className="text-[2.75rem] leading-none font-medium tracking-[-0.04em] text-mist tabular">{big}</p>
            <p className="mt-6 text-[16px] text-mist">{title}</p>
            <p className="mt-1 text-sm leading-relaxed text-mist-3">{body}</p>
          </Reveal>
        ))}
      </div>
    </DarkBand>
  )
}

const FAQ = [
  ['Is this real money?', 'No. Payments are simulated. Amounts are shown in Indian rupees, but no bank, card or UPI account is ever charged.'],
  ['What if the client never reviews my work?', 'After you upload, the client has a review window (72 hours by default). If they neither approve nor ask for changes in that time, the payment is released to you automatically.'],
  ['What if the freelancer never delivers?', 'The money stays locked in escrow. Once the due date has passed by more than 48 hours, the client can reclaim it back to their wallet.'],
  ['Can the client keep asking for changes?', 'No. A client can ask for changes twice per milestone. After that, they approve or raise a dispute.'],
  ['Who decides a dispute?', 'A neutral arbitrator reads both sides and the delivered file, then either releases the money to the freelancer or refunds the client. The money stays locked until then.'],
  ['Can a double click or a bad network pay twice?', 'No. A repeat is ignored and only one payment is made.'],
]

function Faq() {
  return (
    <LightBand id="faq">
      <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionHead eyebrow="Questions" title="Plain answers." />
          <Reveal className="mt-8">
            <PillLink to="/register" size="lg">
              Create a free account <ArrowRight className="size-4" aria-hidden />
            </PillLink>
          </Reveal>
        </div>
        <Accordion type="single" collapsible defaultValue="q0" className="border-t border-ink/10">
          {FAQ.map(([q, a], i) => (
            <AccordionItem key={q} value={`q${i}`} className="border-ink/10">
              <AccordionTrigger className="py-5 text-[17px] font-normal text-ink hover:no-underline">{q}</AccordionTrigger>
              <AccordionContent className="text-[16px] leading-relaxed text-ink-2">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </LightBand>
  )
}

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="How it works"
        title="Three steps. Nobody has to trust anybody first."
        actions={
          <>
            <PillLink href="#simulator" size="lg">
              Run the simulator
            </PillLink>
            <PillLink to="/calculator" tone="glass" size="lg">
              Plan a project
            </PillLink>
          </>
        }
      >
        Both sides trust the escrow instead. The client locks, the freelancer delivers, and the money is released on approval or on a deadline.
      </PageHero>
      <SimulatorSection />
      <Lifecycle />
      <Roles />
      <Rules />
      <Faq />
    </>
  )
}
