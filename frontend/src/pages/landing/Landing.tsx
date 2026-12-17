import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BookCheck,
  CircleDollarSign,
  FileCheck2,
  Fingerprint,
  Landmark,
  Lock,
  PlayCircle,
  Scale,
  ShieldCheck,
  Unlock,
} from 'lucide-react'
import { Brand } from '@/components/brand'
import { DevRoleSwitcher } from '@/components/dev-role-switcher'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { useSession } from '@/lib/session-context'
import { EscrowCalculator } from './Calculator'
import { EscrowSimulator } from './EscrowSimulator'

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } }),
}

function Nav() {
  const { user } = useSession()
  return (
    <header className="sticky top-0 z-40 border-b border-transparent bg-background/75 backdrop-blur-md supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Brand />
        <nav className="hidden items-center gap-1 text-sm font-medium text-muted-foreground md:flex" aria-label="Sections">
          {[
            ['#how', 'How it works'],
            ['#calculator', 'Calculator'],
            ['#proof', 'Proof'],
            ['#faq', 'FAQ'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-md px-3 py-1.5 transition-colors hover:bg-muted hover:text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {user ? (
            <Button asChild size="lg" className="rounded-full px-4">
              <Link to="/dashboard">
                Open workspace <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="lg" className="rounded-full">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild size="lg" className="hidden rounded-full px-4 sm:inline-flex">
                <Link to="/register">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="grid-backdrop absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" aria-hidden />
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.08fr_1fr] lg:pt-20 lg:pb-28">
        <motion.div initial="hidden" animate="visible">
          <motion.p variants={fadeUp} custom={0} className="inline-flex items-center gap-2 rounded-full border bg-white/80 px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden />
            Milestone escrow for Indian freelancers and the people who hire them
          </motion.p>
          <motion.h1 variants={fadeUp} custom={1} className="mt-6 font-heading text-[2.6rem] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance sm:text-6xl">
            Get paid for the work you finish.{' '}
            <span className="bg-gradient-to-r from-primary to-[oklch(0.5_0.19_285)] bg-clip-text text-transparent">Pay only for the work you get.</span>
          </motion.h1>
          <motion.p variants={fadeUp} custom={2} className="mt-6 max-w-xl text-lg leading-relaxed text-muted-foreground">
            The client locks each milestone’s money before work starts. The freelancer delivers. The money is released on approval, or
            automatically when the review window closes. No one holds it but the escrow.
          </motion.p>
          <motion.div variants={fadeUp} custom={3} className="mt-8 flex flex-wrap gap-3">
            <Button asChild className="h-12 rounded-full px-6 text-base shadow-lg shadow-primary/25">
              <Link to="/register">
                Start a protected payment <ArrowRight data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="h-12 rounded-full bg-white px-6 text-base">
              <a href="#how">
                <PlayCircle data-icon="inline-start" /> See how it works
              </a>
            </Button>
          </motion.div>
          <motion.ul variants={fadeUp} custom={4} className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {[
              [BookCheck, 'Double-entry ledger'],
              [ShieldCheck, '72-hour review window'],
              [CircleDollarSign, 'Zero commission'],
            ].map(([Icon, text]) => {
              const I = Icon as typeof BookCheck
              return (
                <li key={text as string} className="inline-flex items-center gap-1.5">
                  <I className="size-4 text-primary" aria-hidden /> {text as string}
                </li>
              )
            })}
          </motion.ul>
        </motion.div>
        <motion.div initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: 0.2, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
          <EscrowSimulator />
        </motion.div>
      </div>
    </section>
  )
}

const FLOW = [
  {
    icon: Lock,
    title: 'Lock',
    body: 'The client funds a milestone. The money moves from the payment gateway into an escrow account that belongs to that milestone alone.',
    foot: 'Freelancer sees “Funded” before starting',
  },
  {
    icon: FileCheck2,
    title: 'Deliver',
    body: 'The freelancer uploads the work. We fingerprint the file with SHA-256 and start a 72-hour review window for the client.',
    foot: 'Up to two rounds of changes',
  },
  {
    icon: Unlock,
    title: 'Release',
    body: 'The client approves and the escrow pays the freelancer’s wallet. If the client stays silent, it releases on its own when the window closes.',
    foot: 'Disputes go to a neutral arbitrator',
  },
]

function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 border-t bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-bold tracking-wider text-primary uppercase">How it works</p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Three steps. Every rupee accounted for.</h2>
          <p className="mt-4 text-lg text-muted-foreground">Nobody has to trust the other side first. Both sides trust the escrow.</p>
        </div>
        <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
          <div className="absolute top-7 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-primary/10 via-primary/40 to-emerald-400/40 md:block" aria-hidden />
          {FLOW.map(({ icon: Icon, title, body, foot }, i) => (
            <motion.li
              key={title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-80px' }}
              transition={{ delay: i * 0.1, duration: 0.5 }}
              className="relative rounded-2xl border bg-white p-6 shadow-sm"
            >
              <span className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-white text-primary ring-1 ring-primary/15">
                <Icon className="size-6" aria-hidden />
                <span className="absolute -top-2 -right-2 grid size-6 place-items-center rounded-full bg-primary text-xs font-bold text-white">{i + 1}</span>
              </span>
              <h3 className="mt-5 text-xl font-bold">{title}</h3>
              <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
              <p className="mt-4 border-t pt-4 text-sm font-medium text-foreground/80">{foot}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function CalculatorSection() {
  return (
    <section id="calculator" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <p className="text-sm font-bold tracking-wider text-primary uppercase">Escrow &amp; milestone calculator</p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">See exactly what gets locked.</h2>
          <p className="mt-4 text-lg text-muted-foreground">Pick a project size and how many milestones. Nothing is skimmed on the way through.</p>
        </div>
        <EscrowCalculator />
      </div>
    </section>
  )
}

const PROOF = [
  { big: '50 → 1', title: 'Fifty clicks, one payout', body: 'Fifty simultaneous approvals of the same milestone release the money exactly once. It is a test in the build.' },
  { big: '= 0', title: 'Books always balance', body: 'Every transaction is a debit and a credit that sum to zero. The inspector re-checks it live.' },
  { big: '1×', title: 'Retries never double-charge', body: 'A retried payment with the same idempotency key replays the first answer instead of paying again.' },
  { big: '₹0.01', title: 'Paise-exact money', body: 'Amounts are whole paise, never floating point, so nothing rounds away between accounts.' },
]

function ProofStrip() {
  return (
    <section id="proof" className="scroll-mt-20 border-y bg-white py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <div className="grid gap-px overflow-hidden rounded-3xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {PROOF.map((p, i) => (
          <motion.div
            key={p.big}
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.08 }}
            className="bg-white p-6 sm:p-7"
          >
            <p className="font-heading text-4xl font-extrabold tracking-tight text-primary tabular">{p.big}</p>
            <p className="mt-3 font-heading font-bold">{p.title}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
          </motion.div>
        ))}
      </div>
      </div>
    </section>
  )
}

const FAQ = [
  ['Is this real money?', 'No. This build uses a simulated payment gateway. Amounts are shown in Indian rupees so the flow feels real, but no bank or card is ever charged.'],
  ['What if the client never reviews my work?', 'After you upload, the client has a review window (72 hours by default). If they neither approve nor ask for changes in that time, the payment is released to you automatically.'],
  ['What if the freelancer never delivers?', 'The money stays locked in escrow. Once the due date has passed by more than 48 hours, the client can reclaim it back to their wallet.'],
  ['Can the client keep asking for changes?', 'No. A client can ask for changes twice per milestone. After that, they approve or raise a dispute.'],
  ['Who decides a dispute?', 'A neutral arbitrator reads both sides and the delivered file, then either releases the money to the freelancer or refunds the client. The money stays locked until then.'],
  ['Can a double click or a bad network pay twice?', 'No. Every money action carries an idempotency key and runs under row locks, so a repeat returns the first result instead of moving money again.'],
]

function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 py-20 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-sm font-bold tracking-wider text-primary uppercase">Questions</p>
          <h2 className="mt-3 text-3xl font-extrabold sm:text-4xl">Plain answers.</h2>
          <p className="mt-4 text-lg text-muted-foreground">If something here is unclear, the ledger inspector shows every rupee as it moves.</p>
          <Button asChild variant="outline" className="mt-6 h-10 rounded-full bg-white px-5">
            <Link to="/register">
              Create a free account <ArrowRight data-icon="inline-end" />
            </Link>
          </Button>
        </div>
        <Accordion type="single" collapsible defaultValue="q0" className="rounded-2xl border bg-white px-6 shadow-sm">
          {FAQ.map(([q, a], i) => (
            <AccordionItem key={q} value={`q${i}`}>
              <AccordionTrigger>{q}</AccordionTrigger>
              <AccordionContent>{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  )
}

function Footer() {
  const cols: [string, [string, string][]][] = [
    ['Product', [['How it works', '#how'], ['Calculator', '#calculator'], ['Proof', '#proof'], ['FAQ', '#faq']]],
    ['Account', [['Sign in', '/login'], ['Create account', '/register'], ['Workspace', '/dashboard'], ['Ledger inspector', '/inspector']]],
  ]
  return (
    <footer className="relative overflow-hidden bg-navy text-slate-300">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/40 to-transparent" aria-hidden />
      <div className="absolute -top-40 right-0 size-[480px] rounded-full bg-primary/20 blur-3xl" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Brand inverted />
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">Milestone escrow with a double-entry ledger, an audit trail, and payments that cannot run twice.</p>
          </div>
          {cols.map(([title, links]) => (
            <div key={title}>
              <p className="text-sm font-semibold text-white">{title}</p>
              <ul className="mt-4 space-y-2.5 text-sm">
                {links.map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith('#') ? (
                      <a href={href} className="transition-colors hover:text-white">{label}</a>
                    ) : (
                      <Link to={href} className="transition-colors hover:text-white">{label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <p className="text-sm font-semibold text-white">Built for trust</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                [Landmark, 'One escrow account per milestone'],
                [Fingerprint, 'SHA-256 proof of every delivery'],
                [Scale, 'Neutral arbitration'],
              ].map(([Icon, text]) => {
                const I = Icon as typeof Landmark
                return (
                  <li key={text as string} className="flex items-center gap-2">
                    <I className="size-4 text-sky-300" aria-hidden /> {text as string}
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
        <div className="mt-14 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="shrink-0 rounded-md bg-amber-400/15 px-2 py-0.5 font-semibold whitespace-nowrap text-amber-300 ring-1 ring-amber-400/30">Simulated payment gateway</span>
            Amounts in INR · No real money moves
          </p>
          <p>© {new Date().getFullYear()} Milestone Escrow · Academic project</p>
        </div>
      </div>
    </footer>
  )
}

export default function Landing() {
  return (
    <div className="min-h-svh">
      <DevRoleSwitcher variant="bar" />
      <Nav />
      <main>
        <Hero />
        <HowItWorks />
        <CalculatorSection />
        <ProofStrip />
        <FaqSection />
      </main>
      <Footer />
    </div>
  )
}
