import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, ArrowRight, BriefcaseBusiness, CheckCircle2, Eye, EyeOff, Laptop, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Brand } from '@/components/brand'
import { DemoAccounts } from '@/components/demo-accounts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioCard, RadioGroup } from '@/components/ui/radio-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WorkspaceSkeleton } from '@/components/page-skeleton'
import { api, isApiError, wasSignedIn, type UserRole } from '@/lib/api'
import { useSession } from '@/lib/session-context'
import { useWorkspaceTheme } from '@/lib/theme'

type Mode = 'login' | 'register'

function PasswordField({
  id,
  value,
  onChange,
  autoComplete,
  invalid,
  describedBy,
}: {
  id: string
  value: string
  onChange: (v: string) => void
  autoComplete: string
  invalid?: boolean
  describedBy?: string
}) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="h-11 rounded-xl bg-card dark:bg-white/[0.04] pr-11"
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  )
}

function FieldError({ id, children }: { id: string; children?: string }) {
  return (
    <AnimatePresence initial={false}>
      {children && (
        <motion.p id={id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="text-xs font-medium text-destructive">
          {children}
        </motion.p>
      )}
    </AnimatePresence>
  )
}

export default function AuthPage({ mode }: { mode: Mode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, status } = useSession()
  // The form already wears the workspace theme, so signing in doesn't flash from light to dark.
  useWorkspaceTheme()
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('CLIENT')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  if (status === 'ready' && user) return <Navigate to={from} replace />
  // Probably signed in already: don't flash the form before the redirect.
  if (status === 'loading' && wasSignedIn()) return <WorkspaceSkeleton path={from} />

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {}
    if (mode === 'register') {
      if (!fullName.trim()) errs.fullName = 'Enter your name as clients and freelancers will see it.'
      else if (fullName.trim().length > 120) errs.fullName = 'Keep your name under 120 characters.'
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) errs.email = 'Enter an email address like name@example.com.'
    if (mode === 'register' && (password.length < 8 || password.length > 72)) errs.password = 'Use 8 to 72 characters.'
    if (mode === 'login' && !password) errs.password = 'Enter your password.'
    return errs
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const errs = validate()
    setFieldErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      if (mode === 'register') {
        await api.auth.register({ email: email.trim(), password, fullName: fullName.trim(), role })
      }
      const me = await api.auth.login(email.trim(), password)
      toast.success(mode === 'register' ? `Welcome, ${me.fullName.split(' ')[0]}. Your account is ready.` : `Welcome back, ${me.fullName.split(' ')[0]}.`)
      navigate(from, { replace: true })
    } catch (err) {
      if (isApiError(err) && err.code === 'EMAIL_EXISTS') setFieldErrors({ email: err.message })
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const switchMode = (next: string) => {
    setError('')
    setFieldErrors({})
    navigate(next === 'register' ? '/register' : '/login', { replace: true, state: location.state })
  }

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <aside className="relative hidden overflow-hidden bg-navy p-10 text-mist-2 lg:flex lg:flex-col">
          <div className="absolute -top-40 -left-40 size-[32rem] bg-[radial-gradient(closest-side,rgba(82,102,235,0.32),transparent)]" aria-hidden />
          <div className="absolute -right-16 -bottom-16 size-[28rem] bg-[radial-gradient(closest-side,rgba(16,185,129,0.12),transparent)]" aria-hidden />
          <Brand inverted className="relative" />
          <div className="relative my-auto max-w-md">
            <h2 className="font-heading text-3xl leading-tight font-medium text-white">
              Money waits in escrow.
              <br />
              <span className="text-sky-300">Not with either of you.</span>
            </h2>
            <ul className="mt-8 space-y-5">
              {[
                [Lock, 'Locked before work starts', 'The client funds each milestone up front, so the freelancer never works on a promise.'],
                [ShieldCheck, 'Released on approval or silence', 'Approve to pay. If the review window closes, it pays automatically.'],
                [CheckCircle2, 'Every rupee accounted for', 'Every movement is recorded and traceable.'],
              ].map(([Icon, title, body]) => {
                const I = Icon as typeof Lock
                return (
                  <li key={title as string} className="flex gap-3">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-white/10 text-sky-300 ring-1 ring-white/10">
                      <I className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block font-semibold text-white">{title as string}</span>
                      <span className="text-sm text-mist-3">{body as string}</span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
          <p className="relative text-xs text-mist-3">Payments are simulated · Amounts in Indian rupees</p>
        </aside>

        <main className="grid-backdrop relative flex flex-col items-center justify-center px-4 py-10 sm:px-8">
          <div className="mb-8 lg:hidden">
            <Brand />
          </div>
          <div className="w-full max-w-md">
            <div className="rounded-3xl border bg-card p-6 shadow-[0_24px_60px_-24px_rgba(30,50,120,0.25)] sm:p-8">
              <Tabs value={mode} onValueChange={switchMode}>
                <TabsList className="grid h-10! w-full grid-cols-2 rounded-xl">
                  <TabsTrigger value="login" className="rounded-lg text-muted-foreground data-active:text-foreground">Sign in</TabsTrigger>
                  <TabsTrigger value="register" className="rounded-lg text-muted-foreground data-active:text-foreground">Create account</TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="mt-6">
                <h1 className="font-heading text-2xl font-medium">{mode === 'login' ? 'Welcome back' : 'Open your free account'}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  {mode === 'login' ? 'Sign in to see your contracts and escrow.' : 'Takes a minute. No card needed.'}
                </p>
              </div>

              <AnimatePresence initial={false}>
                {error && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div role="alert" className="mt-5 flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive">
                      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <span>{error}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <Label htmlFor="fullName">Full name</Label>
                    <Input
                      id="fullName"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      placeholder="Ananya Rao"
                      aria-invalid={!!fieldErrors.fullName || undefined}
                      aria-describedby="fullName-error"
                      className="h-11 rounded-xl bg-card dark:bg-white/[0.04]"
                    />
                    <FieldError id="fullName-error">{fieldErrors.fullName}</FieldError>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                    aria-invalid={!!fieldErrors.email || undefined}
                    aria-describedby="email-error"
                    className="h-11 rounded-xl bg-card dark:bg-white/[0.04]"
                  />
                  <FieldError id="email-error">{fieldErrors.email}</FieldError>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <PasswordField
                    id="password"
                    value={password}
                    onChange={setPassword}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    invalid={!!fieldErrors.password}
                    describedBy="password-error password-hint"
                  />
                  {mode === 'register' && !fieldErrors.password && (
                    <p id="password-hint" className="text-xs text-muted-foreground">8 to 72 characters.</p>
                  )}
                  <FieldError id="password-error">{fieldErrors.password}</FieldError>
                </div>

                {mode === 'register' && (
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-medium">I want to</legend>
                    <RadioGroup value={role} onValueChange={(v) => setRole(v as UserRole)} className="grid-cols-2">
                      <RadioCard value="CLIENT" aria-label="Client: hire and pay">
                        <BriefcaseBusiness className="mb-2 size-5 text-primary" aria-hidden />
                        <span className="block text-sm font-semibold">Hire &amp; pay</span>
                        <span className="block text-xs text-muted-foreground">I’m a client</span>
                      </RadioCard>
                      <RadioCard value="FREELANCER" aria-label="Freelancer: do the work and get paid">
                        <Laptop className="mb-2 size-5 text-primary" aria-hidden />
                        <span className="block text-sm font-semibold">Get paid</span>
                        <span className="block text-xs text-muted-foreground">I’m a freelancer</span>
                      </RadioCard>
                    </RadioGroup>
                  </fieldset>
                )}

                <Button type="submit" disabled={busy} className="mt-2 h-11 w-full rounded-xl text-[15px] shadow-md shadow-primary/20">
                  {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  {mode === 'login' ? 'Sign in' : 'Create account'}
                  {!busy && <ArrowRight data-icon="inline-end" />}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {mode === 'login' ? 'New here? ' : 'Already have an account? '}
                <button type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')} className="font-semibold text-accent-foreground hover:underline">
                  {mode === 'login' ? 'Create an account' : 'Sign in'}
                </button>
              </p>
            </div>

            {mode === 'login' && <DemoAccounts className="mt-5" />}

            <p className="mt-6 text-center text-xs text-muted-foreground">
              <Link to="/" className="inline-block px-3 py-2 hover:text-foreground">← Back to home</Link>
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}
