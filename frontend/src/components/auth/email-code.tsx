/* The flows that need an emailed code: signing in, replacing a forgotten password, and signing up. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from 'cn'
import { EdgeSpaceWarning, FIELD, FormError, PasswordInput, TEXT_BUTTON } from '@/components/auth/fields'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, type SessionUser } from '@/lib/api'

const RESEND_SECONDS = 60
const EMAIL = /^\S+@\S+\.\S+$/
const SUBMIT = 'h-11 w-full rounded-xl text-[15px]'

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong. Try again.')

/** Sending the code, and the minute to wait before it can be sent again. */
function useCode(email: string, purpose: 'LOGIN' | 'PASSWORD_RESET' | 'REGISTER', alreadySent = false) {
  const [sentTo, setSentTo] = useState(alreadySent ? email : '')
  const [until, setUntil] = useState(() => (alreadySent ? Date.now() + RESEND_SECONDS * 1000 : 0))
  const [left, setLeft] = useState(alreadySent ? RESEND_SECONDS : 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')

  useEffect(() => {
    if (!until) return
    // From the clock, not a tick count: a background tab throttles timers.
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)))
    tick()
    const timer = window.setInterval(tick, 500)
    return () => window.clearInterval(timer)
  }, [until])

  async function send() {
    const address = email.trim()
    if (!EMAIL.test(address)) return setError('Enter an email address like name@example.com.')
    setError('')
    setBusy(true)
    try {
      await api.auth.requestCode(address, purpose)
      setSentTo(address)
      setCode('')
      setLeft(RESEND_SECONDS)
      setUntil(Date.now() + RESEND_SECONDS * 1000)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  /** Runs the step that spends the code, with the shared busy and error handling. */
  async function spend(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try {
      await action()
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  function startOver() {
    setSentTo('')
    setUntil(0)
    setError('')
    setCode('')
  }

  return { sentTo, left, busy, error, setError, code, setCode, send, spend, startOver }
}

type Code = ReturnType<typeof useCode>

function EmailStep({ code, email, onEmailChange }: { code: Code; email: string; onEmailChange: (v: string) => void }) {
  return (
    <form
      className="space-y-3.5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void code.send()
      }}
    >
      <FormError>{code.error}</FormError>
      <div className="space-y-1.5">
        <Label htmlFor="code-email">Email</Label>
        <Input id="code-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => onEmailChange(e.target.value)} className={FIELD} />
      </div>
      <Button type="submit" disabled={code.busy} className={SUBMIT}>
        {code.busy && <Loader2 className="animate-spin" aria-hidden />}
        Send 6-digit code
      </Button>
    </form>
  )
}

function CodeStep({ code, onSubmit, submitLabel, lead, onChangeEmail = code.startOver, children }: { code: Code; onSubmit: (e: FormEvent) => void; submitLabel: string; lead?: ReactNode; onChangeEmail?: () => void; children?: ReactNode }) {
  return (
    <form className="space-y-3.5" noValidate onSubmit={onSubmit}>
      <p role="status" className="text-sm leading-relaxed text-muted-foreground">
        {lead ?? (
          <>
            If an account exists for <span className="font-medium break-all text-foreground">{code.sentTo}</span>, a code is on its way. It expires in 5 minutes.
          </>
        )}
      </p>
      <FormError>{code.error}</FormError>
      <div className="space-y-1.5">
        <Label htmlFor="code">6-digit code</Label>
        <Input
          id="code"
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code.code}
          onChange={(e) => code.setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          className={cn(FIELD, 'text-center font-mono text-lg tracking-[0.5em] tabular-nums md:text-lg')}
        />
      </div>
      {children}
      <Button type="submit" disabled={code.busy} className={SUBMIT}>
        {code.busy && <Loader2 className="animate-spin" aria-hidden />}
        {submitLabel}
      </Button>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-5 pt-1">
        <button type="button" className={cn(TEXT_BUTTON, 'tabular-nums')} disabled={code.busy || code.left > 0} onClick={() => void code.send()}>
          {code.left > 0 ? `Resend code in ${code.left}s` : 'Resend code'}
        </button>
        <button type="button" className={TEXT_BUTTON} onClick={onChangeEmail}>
          Use a different email
        </button>
      </div>
    </form>
  )
}

export function OtpSignIn({ email, onEmailChange, onSignedIn }: { email: string; onEmailChange: (v: string) => void; onSignedIn: (user: SessionUser) => void }) {
  const code = useCode(email, 'LOGIN')
  if (!code.sentTo) return <EmailStep code={code} email={email} onEmailChange={onEmailChange} />
  return (
    <CodeStep
      code={code}
      submitLabel="Verify & sign in"
      onSubmit={(e) => {
        e.preventDefault()
        if (code.code.length !== 6) return code.setError('Enter the 6-digit code.')
        void code.spend(async () => onSignedIn(await api.auth.loginWithCode(code.sentTo, code.code)))
      }}
    />
  )
}

/** The second step of creating an account: the form has already had the code sent. */
export function ConfirmSignUp({ email, onVerify, onBack }: { email: string; onVerify: (code: string) => Promise<void>; onBack: () => void }) {
  const code = useCode(email, 'REGISTER', true)
  return (
    <>
      <h1 className="font-heading text-2xl font-medium">Check your email</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">One step left to open your account.</p>
      <CodeStep
        code={code}
        submitLabel="Verify & create account"
        onChangeEmail={onBack}
        lead={
          <>
            We emailed <span className="font-medium break-all text-foreground">{email}</span>. Enter the 6-digit code; it expires in 5 minutes.
          </>
        }
        onSubmit={(e) => {
          e.preventDefault()
          if (code.code.length !== 6) return code.setError('Enter the 6-digit code.')
          void code.spend(() => onVerify(code.code))
        }}
      />
    </>
  )
}

export function ForgotPassword({ email, onEmailChange, onBack, onDone }: { email: string; onEmailChange: (v: string) => void; onBack: () => void; onDone: () => void }) {
  const code = useCode(email, 'PASSWORD_RESET')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (code.code.length !== 6) return code.setError('Enter the 6-digit code.')
    if (password.length < 8 || password.length > 72) return code.setError('Use 8 to 72 characters.')
    if (password !== confirm) return code.setError('The two passwords don’t match.')
    void code.spend(async () => {
      await api.auth.resetPassword(code.sentTo, code.code, password)
      onDone()
    })
  }

  return (
    <>
      <h1 className="font-heading text-2xl font-medium">Reset your password</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        {code.sentTo ? 'Step 2 of 2: enter the code and a new password.' : 'Step 1 of 2: we’ll email you a 6-digit code.'}
      </p>
      {!code.sentTo ? (
        <EmailStep code={code} email={email} onEmailChange={onEmailChange} />
      ) : (
        <CodeStep code={code} submitLabel="Update password" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <PasswordInput id="new-password" autoComplete="new-password" value={password} onChange={setPassword} />
            <EdgeSpaceWarning value={password} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm password</Label>
            <PasswordInput id="confirm-password" autoComplete="new-password" value={confirm} onChange={setConfirm} />
          </div>
        </CodeStep>
      )}
      <div className="mt-6 text-center">
        <button type="button" className={TEXT_BUTTON} onClick={onBack}>
          Back to sign in
        </button>
      </div>
    </>
  )
}
