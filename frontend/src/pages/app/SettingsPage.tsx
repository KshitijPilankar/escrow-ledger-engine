/*
 * Settings (/app/settings): editorial header, underline tabs (kept in ?tab=), hairline sections, and one
 * save bar for every edited field. Theme and sign out act at once; the rest is a draft until saved.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BadgeCheck, Eye, EyeOff, Loader2, Lock, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { FilterTabs } from '@/components/filter-tabs'
import { useTour } from '@/components/tour/TourProvider'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { api, formatInrShort, roleLabel, type SessionUser } from '@/lib/api'
import { useDevMode } from '@/lib/dev'
import { displayName, initials } from '@/lib/domain'
import { useSession } from '@/lib/session-context'
import { useTheme, type ThemePreference } from '@/lib/theme'
import { DemoToolsDialog } from './DemoTools'
import { DIVIDE, ErrorBanner, RULE, SURFACE } from './overview/parts'
import { CTA, STROKE } from './shell-kit'
import { PasswordSection } from './settings/PasswordSection'
import { FIELD_TAB, PHONE, resetSettings, saveSettings, STATES, TABS, useSettings, validate, type Field as Key, type Settings, type TabKey } from './settings/model'
import { Badge, Combobox, CONTROL, Field, Grid, HINT, Section, Segmented, TextField, ToggleRow } from './settings/parts'

/* Unsaved edits outlive a trip to another page (not a reload, which the browser warns about). */
const drafts = new Map<number, Settings>()

const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max)
const code = (v: string, max: number) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, max)

/** "+91 98765 43210" while typing; the stored value is the ten digits. */
const spacedPhone = (v: string) => (v.length > 5 ? `${v.slice(0, 5)} ${v.slice(5)}` : v)

const fours = (v: string) => v.replace(/(\d{4})(?=\d)/g, '$1 ')

/** A pasted number may carry the country code or a leading zero. */
function phoneDigits(v: string): string {
  let d = v.replace(/\D/g, '')
  if (d.length > 10) d = d.replace(/^(91|0)/, '')
  return d.slice(0, 10)
}

function browserName(): string {
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'This browser'
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : ''
  return os ? `${browser} on ${os}` : browser
}

/** Two clicks for anything that can't be undone; the second one has to come from the same button. */
function ConfirmButton({ label, confirm, onConfirm }: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  return (
    <Button
      variant="outline"
      className="h-9 rounded-lg text-rose-700 hover:text-rose-800 dark:text-rose-300 dark:hover:text-rose-200"
      onBlur={() => setArmed(false)}
      onClick={() => {
        if (!armed) return setArmed(true)
        setArmed(false)
        onConfirm()
      }}
    >
      {armed ? confirm : label}
    </Button>
  )
}

/** Reads the server's copy first: the form must never start from blanks and save over it. */
export default function SettingsPage() {
  const { user } = useSession() as { user: SessionUser }
  const { settings, error, reload } = useSettings(user.id, user.fullName)
  if (settings) return <SettingsForm key={user.id} user={user} initial={settings} />
  return error ? (
    <ErrorBanner error={error} onRetry={reload} />
  ) : (
    <div className="space-y-6" aria-busy>
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-96 rounded-2xl" />
    </div>
  )
}

function SettingsForm({ user, initial }: { user: SessionUser; initial: Settings }) {
  const [params, setParams] = useSearchParams()
  const tab: TabKey = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'profile'
  const setTab = (next: TabKey) => setParams(next === 'profile' ? {} : { tab: next }, { replace: true })

  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(() => drafts.get(user.id) ?? saved)
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const [phoneFocused, setPhoneFocused] = useState(false)
  const focusNext = useRef<Key | null>(null)
  const toTop = useRef(false)

  const dirty = (Object.keys(draft) as Key[]).some((k) => draft[k] !== saved[k])
  const errors = validate(draft)
  const shown = (k: Key) => (attempted || touched[k] ? errors[k] : undefined)
  const invalid = FIELD_TAB.filter(([k]) => errors[k])

  const set = <K extends Key>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }))
  /** Everything a text input needs, for the plain string fields. */
  const bind = (k: Exclude<Key, 'persisted' | 'method' | 'reviewDays' | `notify${string}` | `channel${string}`>, clean: (v: string) => string = (v) => v) => ({
    id: `s-${k}`,
    value: draft[k],
    error: shown(k),
    onChange: (v: string) => set(k, clean(v)),
    onBlur: () => setTouched((t) => ({ ...t, [k]: true })),
  })

  useEffect(() => {
    if (!dirty) {
      drafts.delete(user.id)
      return
    }
    drafts.set(user.id, draft)
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, draft, user.id])

  // After a refused save the bad field may sit on another tab; focus it once that tab has rendered.
  useEffect(() => {
    const field = focusNext.current && document.getElementById(`s-${focusNext.current}`)
    if (!field) return
    field.focus({ preventScroll: true })
    // The jump link keeps the heading in view; a refused save centres the field, clear of the save bar.
    if (toTop.current) window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    else field.scrollIntoView({ block: 'center' })
    toTop.current = false
    focusNext.current = null
  })

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!dirty || saving) return
    if (invalid.length) {
      const [field, where] = invalid.find(([, t]) => t === tab) ?? invalid[0]
      setAttempted(true)
      focusNext.current = field
      setTab(where)
      return
    }
    // WhatsApp can't stay on without a number to send to.
    const next: Settings = { ...draft, fullName: draft.fullName.trim(), billingName: draft.billingName.trim(), upi: draft.upi.trim(), channelWhatsapp: !!draft.phone && draft.channelWhatsapp }
    setSaving(true)
    try {
      const stored = await saveSettings(user.id, user.fullName, next)
      setSaved(stored)
      setDraft(stored)
      setTouched({})
      setAttempted(false)
      toast.success('Settings saved', { id: 'settings-saved' })
    } catch (err) {
      // The draft stays, so nothing typed is lost.
      toast.error(err instanceof Error ? err.message : 'Your changes weren’t saved. Try again.', { duration: 6000 })
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    const thrown = draft
    // Nothing has left the browser, so it can simply be put back.
    toast('Changes discarded', { id: 'settings-discarded', duration: 5000, action: { label: 'Undo', onClick: () => setDraft(thrown) } })
    setDraft(saved)
    setTouched({})
    setAttempted(false)
  }

  async function clearSaved() {
    try {
      const fresh = await resetSettings(user.id, user.fullName)
      setSaved(fresh)
      setDraft(fresh)
      setTouched({})
      setAttempted(false)
      toast.success('Preferences reset', { id: 'settings-cleared' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reset. Try again.', { duration: 6000 })
    }
  }

  const whatsappReady = PHONE.test(saved.phone)
  const addNumber = () => {
    focusNext.current = 'phone'
    toTop.current = true
    setTab('profile')
  }
  const primary = <Badge>Primary</Badge>
  const phoneLead = phoneFocused || !!draft.phone

  return (
    <div data-page="settings" className="space-y-6">
      <header data-tour="page-header">
        <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">Settings</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Your profile, payouts and escrow preferences.</p>
      </header>

      <FilterTabs id="settings" label="Settings sections" tabs={TABS} value={tab} onChange={setTab} />

      <form id="settings-form" noValidate onSubmit={save} className={cn('space-y-4', dirty && 'pb-20')}>
        <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`} className={SURFACE}>
          {tab === 'profile' && (
            <>
              <Section
                id="identity-title"
                title="Identity & contact"
                description={
                  <div className="mt-2 flex items-center gap-2">
                    <span aria-hidden className={cn('grid size-9 shrink-0 place-items-center rounded-full border bg-muted text-xs font-semibold text-foreground dark:bg-white/[0.06]', RULE)}>
                      {initials(displayName(saved.fullName))}
                    </span>
                    <Badge>{roleLabel(user.role)}</Badge>
                  </div>
                }
              >
                <Grid>
                  <TextField {...bind('fullName')} label="Full name" autoComplete="name" maxLength={80} />
                  <Field
                    id="s-email"
                    label="Email address"
                    hint={
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                        <BadgeCheck className="size-3.5" strokeWidth={STROKE} aria-hidden /> Your sign-in email. It can’t be changed here.
                      </span>
                    }
                  >
                    {(a11y) => (
                      <div className="relative">
                        <Input {...a11y} readOnly value={user.email} className={cn(CONTROL, 'cursor-not-allowed bg-slate-50 pr-10 text-slate-500 dark:bg-white/[0.03] dark:text-zinc-400')} />
                        <Lock className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-slate-500 dark:text-zinc-400" strokeWidth={STROKE} aria-hidden />
                      </div>
                    )}
                  </Field>
                  <Field id="s-phone" label="Mobile number" error={shown('phone')}>
                    {(a11y) => (
                      <div className="relative">
                        {phoneLead && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted-foreground tabular md:text-sm">+91</span>}
                        <Input
                          {...a11y}
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          placeholder={phoneLead ? 'e.g. 98765 43210' : 'e.g. +91 98765 43210'}
                          value={spacedPhone(draft.phone)}
                          onChange={(e) => set('phone', phoneDigits(e.target.value))}
                          onFocus={() => setPhoneFocused(true)}
                          onBlur={() => {
                            setPhoneFocused(false)
                            setTouched((t) => ({ ...t, phone: true }))
                          }}
                          className={cn(CONTROL, 'tabular', phoneLead && 'pl-12')}
                        />
                      </div>
                    )}
                  </Field>
                  <TextField {...bind('company')} label="Company or studio" placeholder="e.g. Mehta Design Studio" autoComplete="organization" maxLength={80} />
                </Grid>
              </Section>

              <Section id="tax-title" title="Tax & billing" description="The details you want on invoices.">
                <Grid>
                  <TextField {...bind('billingName')} label="Legal billing name" className="sm:col-span-2" maxLength={120} hint="As registered with the tax department." />
                  <TextField {...bind('pan', (v) => code(v, 10))} label="PAN" placeholder="e.g. ABCDE1234F" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" />
                  <TextField {...bind('gstin', (v) => code(v, 15))} label="GSTIN" placeholder="e.g. 27ABCDE1234F1Z5" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" hint="Needed only for GST invoices." />
                  <TextField {...bind('street')} label="Street address" placeholder="e.g. 14 Linking Road, Bandra West" className="sm:col-span-2" autoComplete="street-address" maxLength={160} />
                  <TextField {...bind('city')} label="City" placeholder="e.g. Mumbai" autoComplete="address-level2" maxLength={60} />
                  <Field id="s-state" label="State or union territory">
                    {(a11y) => <Combobox a11y={a11y} value={draft.state} options={STATES} placeholder="Choose a state" search="Search states" onChange={(v) => set('state', v)} />}
                  </Field>
                  <TextField {...bind('pin', (v) => digits(v, 6))} label="PIN code" inputMode="numeric" autoComplete="postal-code" placeholder="e.g. 400001" inputClassName="tabular" />
                </Grid>
              </Section>
            </>
          )}

          {tab === 'payouts' && (
            <>
              <Section id="method-title" title="Settlement method" description="Where you’d like released money to go.">
                <Segmented
                  label="Primary settlement method"
                  options={[
                    { id: 'UPI', label: 'UPI' },
                    { id: 'BANK', label: 'Bank (NEFT / IMPS)' },
                  ]}
                  value={draft.method}
                  onChange={(v) => set('method', v)}
                />
              </Section>

              <Section id="upi-title" title="UPI" badge={draft.method === 'UPI' && primary} description="Instant VPA settlement">
                <TextField
                  {...bind('upi', (v) => v.replace(/\s/g, '').slice(0, 100))}
                  label="UPI ID"
                 
                  className="max-w-sm"
                  placeholder="e.g. aarav@okaxis"
                  autoComplete="off"
                  spellCheck={false}
                  hint={draft.upi && !errors.upi ? 'Format looks right. Not yet verified with your bank.' : 'The ID from your UPI app.'}
                />
              </Section>

              <Section id="bank-title" title="Bank account" badge={draft.method === 'BANK' && primary} description="NEFT &amp; IMPS transfer">
                <Grid>
                  <TextField {...bind('holder')} label="Account holder name" placeholder="e.g. Aarav Mehta" autoComplete="off" maxLength={120} />
                  <TextField {...bind('bank')} label="Bank name" autoComplete="off" placeholder="e.g. HDFC Bank" maxLength={80} />
                  {(
                    [
                      ['account', 'Account number', 'e.g. 50100012345678'],
                      ['accountConfirm', 'Confirm account number', 'Re-enter account number'],
                    ] as const
                  ).map(([k, label, sample]) => (
                    <Field
                      key={k}
                      id={`s-${k}`}
                      label={label}
                      error={shown(k)}
                      hint={
                        k === 'account' ? (
                          saved.accountLast4 ? (
                            `Ends ${saved.accountLast4}. Leave blank to keep it.`
                          ) : undefined
                        ) : draft.accountConfirm ? (
                          <span role="status" className={cn(draft.accountConfirm === draft.account && 'text-emerald-700 dark:text-emerald-300')}>
                            {draft.accountConfirm === draft.account ? 'Numbers match.' : 'Doesn’t match yet.'}
                          </span>
                        ) : undefined
                      }
                    >
                      {(a11y) => (
                        <div className="relative">
                          <Input
                            {...a11y}
                            type={showAccount ? 'text' : 'password'}
                            inputMode="numeric"
                            autoComplete="off"
                            placeholder={k === 'account' && saved.accountLast4 ? `Saved · ••••${saved.accountLast4}` : sample}
                            value={fours(draft[k])}
                            onChange={(e) => {
                              // Keep the caret after the same digit once the spaces move.
                              const box = e.target
                              const before = box.value.slice(0, box.selectionStart ?? box.value.length).replace(/\D/g, '').length
                              set(k, digits(box.value, 18))
                              const at = before + Math.max(0, Math.ceil(before / 4) - 1)
                              window.requestAnimationFrame(() => box.setSelectionRange(at, at))
                            }}
                            onBlur={() => setTouched((t) => ({ ...t, [k]: true }))}
                            className={cn(CONTROL, 'pr-11 tabular')}
                          />
                          <button
                            type="button"
                            onClick={() => setShowAccount((v) => !v)}
                            aria-label={`${showAccount ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                            aria-pressed={showAccount}
                            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                          >
                            {showAccount ? <EyeOff className="size-4" strokeWidth={STROKE} aria-hidden /> : <Eye className="size-4" strokeWidth={STROKE} aria-hidden />}
                          </button>
                        </div>
                      )}
                    </Field>
                  ))}
                  <TextField {...bind('ifsc', (v) => code(v, 11))} label="IFSC code" placeholder="e.g. HDFC0001234" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" />
                </Grid>
              </Section>

              <Section id="threshold-title" title="Minimum withdrawal" description="The smallest amount worth sending out.">
                <Field
                  id="s-minPayout"
                  label="Minimum amount"
                  className="max-w-sm"
                  error={shown('minPayout')}
                  hint="Applies when you withdraw from Payments &amp; Receipts."
                >
                  {(a11y) => (
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted-foreground md:text-sm">₹</span>
                      <Input
                        {...a11y}
                        inputMode="numeric"
                        autoComplete="off"
                        value={draft.minPayout}
                        onChange={(e) => set('minPayout', digits(e.target.value, 7))}
                        onBlur={() => setTouched((t) => ({ ...t, minPayout: true }))}
                        className={cn(CONTROL, 'pl-8 tabular')}
                      />
                    </div>
                  )}
                </Field>
              </Section>
            </>
          )}

          {tab === 'rules' && (
            <>
              <Section
                id="review-title"
                title="Review window"
                description="How long the client has to review delivered work."
              >
                <Segmented
                  label="Default review window"
                  options={(['3', '5', '7', '14'] as const).map((d) => ({ id: d, label: `${d} days` }))}
                  value={draft.reviewDays}
                  onChange={(v) => set('reviewDays', v)}
                />
                <p className={cn(HINT, 'mt-3')}>
                  Default review window for new contracts. Existing contracts keep their original window. If there’s no response in time, the milestone releases to the freelancer automatically.
                </p>
              </Section>
              <Section id="format-title" title="Currency & numbers" description="Fixed for every account.">
                <p className="text-sm font-medium">INR · ₹ Lakhs/Crores · Whole rupees</p>
                <p className={cn(HINT, 'mt-1 tabular')}>For example, {formatInrShort(1_250_00)} and {formatInrShort(1_05_000_00)}.</p>
              </Section>
              <Section id="release-title" title="Releasing funds" description="Fixed for every account.">
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium">
                  Always ask before releasing funds
                  <span className="rounded-full border border-emerald-600/20 bg-emerald-50 px-2 py-0.5 text-[11px] leading-4 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">Enabled</span>
                </p>
                <p className={cn(HINT, 'mt-1')}>A last check before money leaves escrow.</p>
              </Section>
            </>
          )}

          {tab === 'notifications' && (
            <>
              <Section id="events-title" title="Escrow alerts" description="Choose which milestone and dispute events send alerts.">
                <div className={cn('-my-3.5 max-w-xl divide-y', DIVIDE)}>
                  <ToggleRow id="s-notifyFunded" title="Milestone funded" description="Money is locked in escrow." checked={draft.notifyFunded} onChange={(v) => set('notifyFunded', v)} />
                  <ToggleRow id="s-notifySubmitted" title="Work submitted" description="A delivery is waiting for review." checked={draft.notifySubmitted} onChange={(v) => set('notifySubmitted', v)} />
                  <ToggleRow id="s-notifyReleased" title="Milestone released" description="A payout has been initiated." checked={draft.notifyReleased} onChange={(v) => set('notifyReleased', v)} />
                  <ToggleRow id="s-notifyDispute" title="Dispute opened or updated" description="A case needs attention or has been decided." checked={draft.notifyDispute} onChange={(v) => set('notifyDispute', v)} />
                </div>
              </Section>
              <Section id="channel-title" title="Delivery channels" description="Choose where escrow updates are delivered.">
                <div className={cn('-my-3.5 max-w-xl divide-y', DIVIDE)}>
                  <ToggleRow id="s-channelInApp" title="In-app" description="Shown in your notification bell." checked={draft.channelInApp} onChange={(v) => set('channelInApp', v)} />
                  <ToggleRow id="s-channelEmail" title="Email" description={user.email} checked={draft.channelEmail} onChange={(v) => set('channelEmail', v)} />
                  <ToggleRow
                    id="s-channelWhatsapp"
                    title="WhatsApp"
                    description={
                      whatsappReady ? (
                        <span className="tabular">+91 {spacedPhone(saved.phone)}</span>
                      ) : (
                        <button type="button" onClick={addNumber} className="rounded-sm text-left font-medium text-indigo-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 dark:text-indigo-300">
                          Add a mobile number under Profile &amp; Tax →
                        </button>
                      )
                    }
                    checked={whatsappReady && draft.channelWhatsapp}
                    disabled={!whatsappReady}
                    onChange={(v) => set('channelWhatsapp', v)}
                  />
                </div>
              </Section>
            </>
          )}

          {tab === 'workspace' && <Workspace user={user} onClear={clearSaved} />}
        </div>

        {/* Portalled so `fixed` is measured from the window; centred, it stays clear of the bottom-right toasts. */}
        {dirty &&
          createPortal(
            <div data-savebar className={cn(SURFACE, 'fixed bottom-5 left-1/2 z-40 flex w-[min(560px,calc(100vw-2rem))] -translate-x-1/2 flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-md dark:border-white/[0.14] dark:bg-[#16161d]')}>
              <p role="status" className="flex items-center gap-2 text-sm">
                <span className={cn('size-1.5 shrink-0 rounded-full', attempted && invalid.length ? 'bg-rose-500' : 'bg-amber-500')} aria-hidden />
                {attempted && invalid.length ? `Fix ${invalid.length === 1 ? '1 field' : `${invalid.length} fields`} to save` : 'Unsaved changes'}
              </p>
              <div className="ml-auto flex gap-2">
                <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={discard}>
                  Discard
                </Button>
                <Button type="submit" form="settings-form" className={CTA} disabled={saving}>
                  {saving && <Loader2 className="animate-spin" aria-hidden />}
                  Save changes
                </Button>
              </div>
            </div>,
            document.body,
          )}
      </form>
    </div>
  )
}

/* ================================================================ workspace & session */

const THEMES: { id: ThemePreference; label: string }[] = [
  { id: 'light', label: 'Alabaster Light' },
  { id: 'dark', label: 'Obsidian Dark' },
  { id: 'system', label: 'System' },
]

function Workspace({ user, onClear }: { user: SessionUser; onClear: () => void }) {
  const { preference, setTheme } = useTheme()
  const dev = useDevMode()
  const tour = useTour()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      await api.auth.logout()
      toast.success('Signed out', { id: 'signed-out' })
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out. Try again.', { duration: 6000 })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <Section tight id="theme-title" title="Appearance" description="Applies at once, on this device.">
        <Segmented label="Theme" options={THEMES} value={preference} onChange={setTheme} className="grid w-full max-w-md [&>button]:px-1" />
        <p className={cn(HINT, 'mt-2')}>System matches your device theme automatically.</p>
      </Section>

      {tour.available && (
        <Section tight id="tour-title" title="Guided tour" description="A short walk through your workspace.">
          <Button type="button" variant="outline" className="h-11 rounded-lg" onClick={tour.start}>
            Replay guided tour
          </Button>
        </Section>
      )}

      <PasswordSection email={user.email} />

      <Section tight id="session-title" title="Session" description="Signing out ends this session in every tab.">
        <dl className={cn('max-w-lg divide-y border-y text-sm', DIVIDE, RULE)}>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
            <dt className="text-muted-foreground">Browser</dt>
            <dd className="font-medium">{browserName()}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2.5">
            <dt className="text-muted-foreground">Signed in as</dt>
            <dd className="min-w-0 font-medium break-all">{user.email}</dd>
          </div>
        </dl>
        <Button type="button" variant="outline" className="mt-3 h-9 rounded-lg" onClick={() => void signOut()} disabled={signingOut}>
          {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut strokeWidth={STROKE} aria-hidden />} Sign out
        </Button>
      </Section>

      <Section tight id="danger-title" title="Danger zone" description="Clears your saved billing, tax, payout, and notification preferences. Active contracts and ledger records remain intact.">
        <ConfirmButton label="Reset preferences" confirm="Click again to reset" onConfirm={onClear} />
      </Section>

      {dev && (
        <div className={cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t px-5 py-2 sm:px-8', RULE)}>
          <p className={HINT}>Demo environment · Presenter controls</p>
          <Button type="button" variant="ghost" size="sm" className="-ml-2.5 h-8 rounded-lg text-muted-foreground sm:-mr-2.5 sm:ml-0" onClick={() => setToolsOpen(true)}>
            Open demo tools
          </Button>
          <DemoToolsDialog user={user} open={toolsOpen} onOpenChange={setToolsOpen} />
        </div>
      )}
    </>
  )
}
