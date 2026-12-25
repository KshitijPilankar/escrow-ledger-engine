/*
 * Settings (/app/settings): editorial header, underline tabs (kept in ?tab=), hairline sections, and one
 * save bar for every edited field. Theme and sign out act at once; the rest is a draft until saved.
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BadgeCheck, Eye, EyeOff, Loader2, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { FilterTabs } from '@/components/filter-tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { api, formatInrShort, roleLabel, type SessionUser } from '@/lib/api'
import { useDevMode } from '@/lib/dev'
import { useSession } from '@/lib/session-context'
import { useTheme, type ThemePreference } from '@/lib/theme'
import { DemoToolsDialog } from './DemoTools'
import { DIVIDE, RULE, Segmented, SURFACE } from './overview/parts'
import { CTA, STROKE } from './shell-kit'
import { defaults, FIELD_TAB, forget, load, STATES, store, TABS, validate, type Field as Key, type Settings, type TabKey } from './settings/model'
import { CONTROL, Field, Grid, HINT, Section, TextField, ToggleRow } from './settings/parts'

/* Unsaved edits outlive a trip to another page (not a reload, which the browser warns about). */
const drafts = new Map<number, Settings>()

const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max)
const code = (v: string, max: number) => v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, max)

/** "+91 98765 43210" while typing; the stored value is the ten digits. */
const spacedPhone = (v: string) => (v.length > 5 ? `${v.slice(0, 5)} ${v.slice(5)}` : v)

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

export default function SettingsPage() {
  const { user } = useSession() as { user: SessionUser }
  const [params, setParams] = useSearchParams()
  const tab: TabKey = TABS.find((t) => t.key === params.get('tab'))?.key ?? 'profile'
  const setTab = (next: TabKey) => setParams(next === 'profile' ? {} : { tab: next }, { replace: true })

  const [saved, setSaved] = useState(() => load(user.id, user.fullName))
  const [draft, setDraft] = useState(() => drafts.get(user.id) ?? saved)
  const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [showAccount, setShowAccount] = useState(false)
  const focusNext = useRef<Key | null>(null)

  const dirty = (Object.keys(draft) as Key[]).some((k) => draft[k] !== saved[k])
  const errors = validate(draft)
  const shown = (k: Key) => (attempted || touched[k] ? errors[k] : undefined)
  const invalid = FIELD_TAB.filter(([k]) => errors[k])

  const set = <K extends Key>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }))
  /** Everything a text input needs, for the plain string fields. */
  const bind = (k: Exclude<Key, 'method' | 'reviewDays' | `notify${string}` | `channel${string}` | 'confirmRelease'>, clean: (v: string) => string = (v) => v) => ({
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
    // Centred, so the save bar doesn't cover the message under the field.
    field.scrollIntoView({ block: 'center' })
    field.focus({ preventScroll: true })
    focusNext.current = null
  })

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!dirty) return
    if (invalid.length) {
      const [field, where] = invalid.find(([, t]) => t === tab) ?? invalid[0]
      setAttempted(true)
      focusNext.current = field
      setTab(where)
      return
    }
    const next: Settings = { ...draft, fullName: draft.fullName.trim(), billingName: draft.billingName.trim(), upi: draft.upi.trim() }
    if (!store(user.id, next)) {
      toast.error('This browser is blocking storage, so the changes weren’t saved.', { duration: 6000 })
      return
    }
    setSaved(next)
    setDraft(next)
    setTouched({})
    setAttempted(false)
    toast.success('Settings saved')
  }

  function discard() {
    setDraft(saved)
    setTouched({})
    setAttempted(false)
  }

  function clearSaved() {
    forget(user.id)
    const fresh = defaults(user.fullName)
    setSaved(fresh)
    setDraft(fresh)
    setTouched({})
    setAttempted(false)
    toast.success('Saved details removed from this device')
  }

  return (
    <div data-page="settings" className="space-y-6">
      <header>
        <h1 className="editorial-serif text-3xl leading-tight tracking-tight sm:text-[36px]">Settings</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Your profile, payouts and escrow preferences.</p>
      </header>

      <FilterTabs id="settings" label="Settings sections" tabs={TABS} value={tab} onChange={setTab} />

      <form noValidate onSubmit={save} className="space-y-4">
        <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`} className={SURFACE}>
          {tab === 'profile' && (
            <>
              <Section
                id="identity-title"
                title="Identity & contact"
                description={
                  <span className={cn('mt-1 inline-flex rounded-md border px-2 py-0.5 text-xs font-medium text-foreground', RULE)}>{roleLabel(user.role)}</span>
                }
              >
                <Grid>
                  <TextField {...bind('fullName')} label="Full name" autoComplete="name" maxLength={80} />
                  <Field
                    id="s-email"
                    label="Email address"
                    hint={
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <BadgeCheck className="size-3.5" strokeWidth={STROKE} aria-hidden /> Your sign-in email. It can’t be changed here.
                      </span>
                    }
                  >
                    {(a11y) => <Input {...a11y} readOnly value={user.email} className={cn(CONTROL, 'text-muted-foreground')} />}
                  </Field>
                  <Field id="s-phone" label="Mobile number" optional error={shown('phone')}>
                    {(a11y) => (
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-muted-foreground tabular md:text-sm">+91</span>
                        <Input
                          {...a11y}
                          type="tel"
                          inputMode="numeric"
                          autoComplete="tel-national"
                          placeholder="98765 43210"
                          value={spacedPhone(draft.phone)}
                          onChange={(e) => set('phone', phoneDigits(e.target.value))}
                          onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                          className={cn(CONTROL, 'pl-12 tabular')}
                        />
                      </div>
                    )}
                  </Field>
                  <TextField {...bind('company')} label="Company or studio" optional autoComplete="organization" maxLength={80} />
                  <TextField {...bind('location')} label="City and state" optional placeholder="Mumbai, Maharashtra" maxLength={80} />
                </Grid>
              </Section>

              <Section id="tax-title" title="Tax & billing" description="The details you want on invoices.">
                <Grid>
                  <TextField {...bind('billingName')} label="Legal billing name" className="sm:col-span-2" maxLength={120} hint="As registered with the tax department." />
                  <TextField {...bind('pan', (v) => code(v, 10))} label="PAN" optional placeholder="ABCDE1234F" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" />
                  <TextField {...bind('gstin', (v) => code(v, 15))} label="GSTIN" optional placeholder="27ABCDE1234F1Z5" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" hint="Needed only for GST invoices." />
                  <TextField {...bind('street')} label="Street address" optional className="sm:col-span-2" autoComplete="street-address" maxLength={160} />
                  <TextField {...bind('city')} label="City" optional autoComplete="address-level2" maxLength={60} />
                  <Field id="s-state" label="State or union territory" optional>
                    {(a11y) => (
                      <Select value={draft.state} onValueChange={(v) => set('state', v)}>
                        <SelectTrigger {...a11y} className={cn(CONTROL, 'w-full data-[size=default]:h-10')}>
                          <SelectValue placeholder="Choose a state" />
                        </SelectTrigger>
                        <SelectContent position="popper" className="max-h-72">
                          {STATES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {s}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  </Field>
                  <TextField {...bind('pin', (v) => digits(v, 6))} label="PIN code" optional inputMode="numeric" autoComplete="postal-code" placeholder="400001" inputClassName="tabular" />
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

              <Section id="upi-title" title="UPI" description={draft.method === 'UPI' ? 'Primary method' : 'Backup method'}>
                <TextField
                  {...bind('upi', (v) => v.replace(/\s/g, '').slice(0, 100))}
                  label="UPI ID"
                  optional
                  className="max-w-sm"
                  placeholder="aarav@okaxis"
                  autoComplete="off"
                  spellCheck={false}
                  hint={draft.upi && !errors.upi ? 'Format looks right. Not yet verified with your bank.' : 'The ID from your UPI app.'}
                />
              </Section>

              <Section id="bank-title" title="Bank account" description={draft.method === 'BANK' ? 'Primary method' : 'Backup method'}>
                <Grid>
                  <TextField {...bind('holder')} label="Account holder name" optional autoComplete="off" maxLength={120} />
                  <TextField {...bind('bank')} label="Bank name" optional autoComplete="off" placeholder="HDFC Bank" maxLength={80} />
                  <Field id="s-account" label="Account number" optional error={shown('account')}>
                    {(a11y) => (
                      <div className="relative">
                        <Input
                          {...a11y}
                          type={showAccount ? 'text' : 'password'}
                          inputMode="numeric"
                          autoComplete="off"
                          value={draft.account}
                          onChange={(e) => set('account', digits(e.target.value, 18))}
                          onBlur={() => setTouched((t) => ({ ...t, account: true }))}
                          className={cn(CONTROL, 'pr-11 tabular')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowAccount((v) => !v)}
                          aria-label={showAccount ? 'Hide account number' : 'Show account number'}
                          aria-pressed={showAccount}
                          className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {showAccount ? <EyeOff className="size-4" strokeWidth={STROKE} aria-hidden /> : <Eye className="size-4" strokeWidth={STROKE} aria-hidden />}
                        </button>
                      </div>
                    )}
                  </Field>
                  <TextField {...bind('accountConfirm', (v) => digits(v, 18))} label="Confirm account number" optional type={showAccount ? 'text' : 'password'} inputMode="numeric" autoComplete="off" inputClassName="tabular" />
                  <TextField {...bind('ifsc', (v) => code(v, 11))} label="IFSC code" optional placeholder="HDFC0001234" autoComplete="off" spellCheck={false} inputClassName="font-mono tabular" />
                </Grid>
              </Section>

              <Section id="threshold-title" title="Payout threshold" description="The smallest balance worth sending out.">
                <Field
                  id="s-minPayout"
                  label="Minimum auto-payout"
                  className="max-w-sm"
                  error={shown('minPayout')}
                  hint={
                    errors.minPayout
                      ? undefined
                      : `Hold balances under ${formatInrShort(Number(draft.minPayout) * 100)} in the wallet. Automatic payouts aren’t switched on yet.`
                  }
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
                  If there’s no response within the window, the milestone releases to the freelancer automatically. Each contract keeps the window chosen when it was created; this default isn’t applied to new contracts yet.
                </p>
              </Section>
              <Section id="format-title" title="Currency & numbers" description="Fixed for every account.">
                <p className="text-sm font-medium">INR · ₹ Lakhs/Crores · Whole rupees</p>
                <p className={cn(HINT, 'mt-1 tabular')}>For example, {formatInrShort(1_250_00)} and {formatInrShort(1_05_000_00)}.</p>
              </Section>
              <Section id="release-title" title="Releasing funds">
                <ToggleRow
                  id="s-confirmRelease"
                  title="Ask me to confirm before releasing"
                  description="A last check before money leaves escrow. Releases currently always ask."
                  checked={draft.confirmRelease}
                  onChange={(v) => set('confirmRelease', v)}
                />
              </Section>
            </>
          )}

          {tab === 'notifications' && (
            <>
              <Section id="events-title" title="What to tell you" description="Escrow events worth an alert.">
                <div className={cn('divide-y', DIVIDE)}>
                  <ToggleRow id="s-notifyFunded" title="Milestone funded" description="Money is locked in escrow." checked={draft.notifyFunded} onChange={(v) => set('notifyFunded', v)} />
                  <ToggleRow id="s-notifySubmitted" title="Work submitted" description="A delivery is waiting for review." checked={draft.notifySubmitted} onChange={(v) => set('notifySubmitted', v)} />
                  <ToggleRow id="s-notifyReleased" title="Milestone released" description="A payout has been initiated." checked={draft.notifyReleased} onChange={(v) => set('notifyReleased', v)} />
                  <ToggleRow id="s-notifyDispute" title="Dispute opened or updated" description="A case needs attention or has been decided." checked={draft.notifyDispute} onChange={(v) => set('notifyDispute', v)} />
                </div>
              </Section>
              <Section id="channel-title" title="Delivery channels" description="Only in-app alerts are sent today. Email and WhatsApp choices are saved for later.">
                <div className={cn('divide-y', DIVIDE)}>
                  <ToggleRow id="s-channelInApp" title="In-app" description="The bell in the top bar." checked={draft.channelInApp} onChange={(v) => set('channelInApp', v)} />
                  <ToggleRow id="s-channelEmail" title="Email" description={user.email} checked={draft.channelEmail} onChange={(v) => set('channelEmail', v)} />
                  <ToggleRow
                    id="s-channelWhatsapp"
                    title="WhatsApp"
                    description={saved.phone ? `+91 ${spacedPhone(saved.phone)}` : 'Add a mobile number under Profile & Tax.'}
                    checked={draft.channelWhatsapp}
                    onChange={(v) => set('channelWhatsapp', v)}
                  />
                </div>
              </Section>
            </>
          )}

          {tab === 'workspace' && <Workspace user={user} onClear={clearSaved} />}
        </div>

        {dirty ? (
          <div className={cn(SURFACE, 'sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 shadow-lg dark:bg-[#16161d]')}>
            <p role="status" className="flex items-center gap-2 text-sm">
              <span className={cn('size-1.5 shrink-0 rounded-full', attempted && invalid.length ? 'bg-rose-500' : 'bg-amber-500')} aria-hidden />
              {attempted && invalid.length ? `Fix ${invalid.length === 1 ? '1 field' : `${invalid.length} fields`} to save` : 'Unsaved changes'}
            </p>
            <div className="ml-auto flex gap-2">
              <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={discard}>
                Discard
              </Button>
              <Button type="submit" className={CTA}>
                Save changes
              </Button>
            </div>
          </div>
        ) : (
          tab !== 'workspace' && <p className={HINT}>Saved in this browser only. Payments and contracts don’t read these details yet.</p>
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
  const dev = useDevMode({ probe: false })
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)

  async function signOut() {
    setSigningOut(true)
    try {
      await api.auth.logout()
      toast.success('Signed out')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign out. Try again.', { duration: 6000 })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <Section id="theme-title" title="Appearance" description="Applies at once, on this device.">
        <div className="max-w-md [&_button]:px-1 [&_button]:whitespace-nowrap [&>div]:grid [&>div]:w-full">
          <Segmented label="Theme" options={THEMES} value={preference} onChange={setTheme} />
        </div>
        <p className={cn(HINT, 'mt-3')}>System follows your device’s light or dark setting. The top-bar button switches between light and dark.</p>
      </Section>

      <Section id="session-title" title="Session" description="Signing out ends this session in every tab.">
        <dl className={cn('divide-y border-y text-sm', DIVIDE, RULE)}>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
            <dt className="text-muted-foreground">Browser</dt>
            <dd className="font-medium">{browserName()}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-3">
            <dt className="text-muted-foreground">Signed in as</dt>
            <dd className="min-w-0 font-medium break-all">{user.email}</dd>
          </div>
        </dl>
        <Button type="button" variant="outline" className="mt-4 h-9 rounded-lg" onClick={() => void signOut()} disabled={signingOut}>
          {signingOut ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut strokeWidth={STROKE} aria-hidden />} Sign out
        </Button>
      </Section>

      {dev && (
        <Section id="demo-title" title="Demo environment" description="Presenter controls for this demo server.">
          <Button type="button" variant="outline" className="h-9 rounded-lg" onClick={() => setToolsOpen(true)}>
            Open demo tools
          </Button>
          <DemoToolsDialog user={user} open={toolsOpen} onOpenChange={setToolsOpen} />
        </Section>
      )}

      <Section id="danger-title" title="Danger zone" description="Removes the profile, tax, bank and preference details saved in this browser. Your account and contracts are not touched.">
        <ConfirmButton label="Clear saved details" confirm="Click again to clear" onConfirm={onClear} />
      </Section>
    </>
  )
}
