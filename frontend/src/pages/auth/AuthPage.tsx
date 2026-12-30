import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { AuthLayout, type AuthLayoutProps, type AuthMode, type AuthValues } from '@/components/auth/AuthLayout'
import { WorkspaceSkeleton } from '@/components/page-skeleton'
import { api, wasSignedIn, type SessionUser } from '@/lib/api'
import { useDemoAvailable } from '@/lib/dev'
import { lastAuthWasGoogle, leaveForGoogle, rememberAuthMethod } from '@/lib/google-auth'
import { useSession } from '@/lib/session-context'
import { useWorkspaceTheme } from '@/lib/theme'

type FieldErrors = AuthLayoutProps['fieldErrors']

/** Owns all auth state and handlers. How it looks is up to AuthLayout. */
export default function AuthPage({ mode }: { mode: AuthMode }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, status } = useSession()
  // The form already wears the workspace theme, so signing in doesn't flash from light to dark.
  useWorkspaceTheme()
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'

  const [values, setValues] = useState<AuthValues>({ fullName: '', email: '', password: '', role: 'CLIENT' })
  const [busy, setBusy] = useState(false)
  const [params] = useSearchParams()
  // The server sends a failed or cancelled Google sign-in back here with ?error=oauth.
  const [error, setError] = useState(params.get('error') === 'oauth' ? 'Google sign-in didn’t finish. Try again.' : '')
  const [googleLastUsed] = useState(lastAuthWasGoogle)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [confirmingEmail, setConfirmingEmail] = useState('')
  // The server says whether the demo is switched on.
  const demo = useDemoAvailable()

  if (status === 'ready' && user) return <Navigate to={from} replace />
  // Probably signed in already: don't flash the form before the redirect.
  if (status === 'loading' && wasSignedIn()) return <WorkspaceSkeleton path={from} />

  const fullName = values.fullName.trim()
  const email = values.email.trim()
  const { password, role } = values

  function validate(): FieldErrors {
    const errs: FieldErrors = {}
    if (mode === 'register') {
      if (!fullName) errs.fullName = 'Enter your name as clients and freelancers will see it.'
      else if (fullName.length > 120) errs.fullName = 'Keep your name under 120 characters.'
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) errs.email = 'Enter an email address like name@example.com.'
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
        await api.auth.requestCode(email, 'REGISTER')
        setConfirmingEmail(email)
      } else {
        signedIn(await api.auth.login(email, password))
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  function signedIn(me: SessionUser) {
    rememberAuthMethod('email')
    toast.success(mode === 'register' ? `Welcome, ${me.fullName.split(' ')[0]}. Your account is ready.` : `Welcome back, ${me.fullName.split(' ')[0]}.`)
    navigate(from, { replace: true })
  }

  /** Errors are shown by the code step, so they are left to throw. */
  async function confirmSignUp(otp: string) {
    await api.auth.register({ email: confirmingEmail, password, fullName, role, otp })
    signedIn(await api.auth.login(confirmingEmail, password))
  }

  function passwordReset() {
    setError('')
    setFieldErrors({})
    setValues((v) => ({ ...v, password: '' }))
    toast.success('Password updated. Sign in with your new password.')
  }

  function switchMode(next: AuthMode) {
    setError('')
    setFieldErrors({})
    setConfirmingEmail('')
    navigate(next === 'register' ? '/register' : '/login', { replace: true, state: location.state })
  }

  return (
    <AuthLayout
      mode={mode}
      onModeChange={switchMode}
      values={values}
      onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
      onSubmit={(e) => void submit(e)}
      busy={busy}
      error={error}
      fieldErrors={fieldErrors}
      google={{ lastUsed: googleLastUsed, onLeave: () => leaveForGoogle(from) }}
      onSignedIn={signedIn}
      onPasswordReset={passwordReset}
      confirmingEmail={confirmingEmail}
      onConfirmSignUp={confirmSignUp}
      onCancelSignUp={() => setConfirmingEmail('')}
      demoAvailable={demo === true}
    />
  )
}
