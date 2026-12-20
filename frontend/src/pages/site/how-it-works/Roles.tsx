import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Briefcase, Check, Gavel, ShieldCheck, UserRound } from 'lucide-react'
import { cn } from 'cn'
import { Spotlight, trackPointer } from '@/components/auth/AuthLayout'
import { GLIDE } from '@/lib/motion'
import { Reveal } from '../parts'
import { EASE_OUT } from '../site-config'
import { FOCUS, Heading, Section } from './kit'
import { AdminPreview, ArbitratorPreview, ClientPreview, FreelancerPreview } from './RolePreviews'

const ROLES = [
  {
    key: 'client',
    label: 'Client',
    icon: Briefcase,
    does: ['Creates the contract with the freelancer’s email', 'Adds milestones with an amount and a due date', 'Locks each milestone before work starts', 'Approves, or asks for changes up to twice', 'Reclaims if nothing is delivered 48\u00a0h after the due date'],
    safeTitle: 'What protects them',
    safe: ['Money moves only for delivered work', 'Every delivery is time-stamped and sealed', 'A neutral arbitrator if things go wrong'],
    preview: ClientPreview,
  },
  {
    key: 'freelancer',
    label: 'Freelancer',
    icon: UserRound,
    does: ['Accepts the contract', 'Starts only once a milestone shows Funded', 'Uploads the deliverable for review', 'Revises when changes are requested', 'Gets paid into the wallet on release'],
    safeTitle: 'What protects them',
    safe: ['The money is visible before work starts', 'Silence releases payment automatically', 'Changes are capped at two rounds'],
    preview: FreelancerPreview,
  },
  {
    key: 'arbitrator',
    label: 'Arbitrator',
    icon: Gavel,
    does: ['Sees the queue of open disputes', 'Reads both sides and downloads the evidence', 'Confirms the file is the original', 'Releases to the freelancer or refunds the client', 'Leaves notes on the decision'],
    safeTitle: 'What protects them',
    safe: ['Cannot see wallets or the ledger', 'Cannot move money except by deciding', 'Every decision lands in the audit trail'],
    preview: ArbitratorPreview,
  },
  {
    key: 'admin',
    label: 'Admin',
    icon: ShieldCheck,
    does: ['Watches the books-balanced health check', 'Inspects every account and money trail', 'Reads the audit trail live'],
    safeTitle: 'Built-in guardrails',
    safe: ['Cannot edit balances', 'Cannot approve on a client’s behalf', 'Sees everything, changes nothing silently'],
    preview: AdminPreview,
  },
] as const

type Role = (typeof ROLES)[number]
type RoleKey = Role['key']

/**
 * Holds every role's content in one grid cell, so the card is always as tall as its longest one and nothing below it
 * moves. The hidden ones are `invisible`: not focusable, not read out, and gone at once so two roles never overlap.
 */
function RoleCard({ role, className, children }: { role: RoleKey; className: string; children: (r: Role, active: boolean) => ReactNode }) {
  return (
    <div onPointerMove={trackPointer} data-role-card className={cn('group/spot relative grid min-h-[300px] grid-cols-[minmax(0,1fr)] rounded-xl border border-white/[0.08] p-5 sm:p-6', className)}>
      <Spotlight />
      {ROLES.map((r) => (
        <div key={r.key} data-role={r.key} className={cn('relative flex min-w-0 flex-col [grid-area:1/1]', role === r.key ? 'visible' : 'invisible')}>
          {children(r, role === r.key)}
        </div>
      ))}
    </div>
  )
}

const LIST = { off: {}, on: { transition: { staggerChildren: 0.018 } } }
const ITEM = { off: { opacity: 0, y: 6, transition: { duration: 0 } }, on: { opacity: 1, y: 0, transition: { duration: 0.14, ease: EASE_OUT } } }

export function Roles() {
  const [role, setRole] = useState<RoleKey>('client')

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const now = ROLES.findIndex((r) => r.key === role)
    const last = ROLES.length - 1
    const next = { ArrowRight: now === last ? 0 : now + 1, ArrowLeft: now === 0 ? last : now - 1, Home: 0, End: last }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setRole(ROLES[next].key)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }

  return (
    <Section id="roles">
      <Heading title="Four seats at the table. Each one sees only its own controls." />
      <Reveal i={1}>
        {/* `isolate` and no z-index on the buttons: the indicator (z-0) stays behind all four labels (z-10) while it slides. */}
        <div role="tablist" aria-label="Roles" onKeyDown={onKeyDown} className="relative isolate mt-10 grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#101015] p-1 sm:inline-grid sm:grid-cols-4">
          {ROLES.map(({ key, label, icon: Icon }) => {
            const on = role === key
            return (
              <button
                key={key}
                type="button"
                role="tab"
                id={`role-tab-${key}`}
                aria-selected={on}
                aria-controls="role-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setRole(key)}
                className={cn('relative flex h-11 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors duration-150 sm:h-10', FOCUS, on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
              >
                {on && <motion.span layoutId="role-indicator" transition={GLIDE} className="absolute inset-0 z-0 border border-white/[0.1] bg-[#24242E]" style={{ borderRadius: 8 }} aria-hidden />}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon className="size-4" aria-hidden />
                  {label}
                </span>
              </button>
            )
          })}
        </div>
        <div id="role-panel" role="tabpanel" aria-labelledby={`role-tab-${role}`} className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <RoleCard role={role} className="bg-[#101015]">
            {(r, active) => (
              <>
                <h3 className="text-sm font-medium tracking-normal text-zinc-400">What the {r.label.toLowerCase()} does</h3>
                <motion.ol variants={LIST} initial={false} animate={active ? 'on' : 'off'} className="mt-4 mb-6 space-y-3">
                  {r.does.map((d, i) => (
                    <motion.li key={d} variants={ITEM} className="flex gap-3 text-[15px] leading-normal text-zinc-100">
                      <span className="w-4 shrink-0 text-zinc-400 tabular-nums">{i + 1}</span>
                      {d}
                    </motion.li>
                  ))}
                </motion.ol>
                <div className="mt-auto border-t border-white/[0.07] pt-4">
                  <h3 className="text-[13px] leading-5 font-medium tracking-normal text-zinc-400">{r.safeTitle}</h3>
                  <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
                    {r.safe.map((d) => (
                      <li key={d} className="flex items-start gap-2 text-[13px] leading-5 text-zinc-200">
                        <Check className="mt-[3px] size-3.5 shrink-0 text-emerald-400" aria-hidden />
                        {d}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}
          </RoleCard>
          <RoleCard
            role={role}
            className="bg-[#0E0E14] before:pointer-events-none before:absolute before:inset-x-8 before:-top-px before:h-px before:bg-linear-to-r before:from-transparent before:via-white/25 before:to-transparent"
          >
            {(r, active) => {
              const Preview = r.preview
              return (
                <>
                  <h3 className="sr-only">A preview of the {r.label.toLowerCase()}’s controls</h3>
                  <Preview active={active} />
                </>
              )
            }}
          </RoleCard>
        </div>
      </Reveal>
    </Section>
  )
}
