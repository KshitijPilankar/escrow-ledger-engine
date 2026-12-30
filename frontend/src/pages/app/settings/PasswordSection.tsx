/*
 * Settings → Workspace & Session → Password. It saves on its own button, not the page's save bar. The page is
 * already one <form>, so these fields belong to a second, empty one through their `form` attribute.
 */
import { useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { api, isApiError } from '@/lib/api'
import { CTA, STROKE } from '../shell-kit'
import { CONTROL, Field, HINT, Section } from './parts'

const EMPTY = { current: '', next: '', confirm: '' }
type Key = keyof typeof EMPTY

const FIELDS: [Key, string, string][] = [
  ['current', 'Current password', 'current-password'],
  ['next', 'New password', 'new-password'],
  ['confirm', 'Confirm new password', 'new-password'],
]

export function PasswordSection({ email }: { email: string }) {
  const [values, setValues] = useState(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({})
  const [shown, setShown] = useState<Partial<Record<Key, boolean>>>({})
  const [saving, setSaving] = useState(false)

  function validate(): Partial<Record<Key, string>> {
    if (!values.current) return { current: 'Enter your current password.' }
    if (values.next.length < 8 || values.next.length > 72) return { next: 'Use 8 to 72 characters.' }
    if (values.next === values.current) return { next: 'Choose a password that differs from your current one.' }
    if (values.confirm !== values.next) return { confirm: 'The two passwords don’t match.' }
    return {}
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    // React bubbles through portals: without this the page's own save would run too.
    e.stopPropagation()
    if (saving) return
    const found = validate()
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) return document.getElementById(`password-${first}`)?.focus()
    setSaving(true)
    try {
      await api.auth.changePassword(values.current, values.next)
      setValues(EMPTY)
      setShown({})
      toast.success('Password updated. Other devices were signed out.', { id: 'password' })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Your password wasn’t changed. Try again.'
      if (isApiError(err) && err.code === 'WRONG_PASSWORD') setErrors({ current: message })
      toast.error(message, { id: 'password', duration: 6000 })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Section tight id="password-title" title="Password" description="Changing it signs out your other devices.">
      {createPortal(<form id="password-form" noValidate onSubmit={(e) => void submit(e)} />, document.body)}
      {/* For password managers: which account these belong to. */}
      <input type="text" form="password-form" autoComplete="username" value={email} readOnly hidden />
      <div className="max-w-sm space-y-4">
        {FIELDS.map(([key, label, autoComplete]) => (
          <Field key={key} id={`password-${key}`} label={label} error={errors[key]} hint={key === 'next' ? '8 to 72 characters.' : undefined}>
            {(a11y) => (
              <div className="relative">
                <Input
                  {...a11y}
                  form="password-form"
                  type={shown[key] ? 'text' : 'password'}
                  autoComplete={autoComplete}
                  value={values[key]}
                  onChange={(e) => {
                    setValues((v) => ({ ...v, [key]: e.target.value }))
                    setErrors({})
                  }}
                  className={cn(CONTROL, 'h-11 pr-11')}
                />
                <button
                  type="button"
                  onClick={() => setShown((s) => ({ ...s, [key]: !s[key] }))}
                  aria-label={`${shown[key] ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
                  aria-pressed={!!shown[key]}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {shown[key] ? <EyeOff className="size-4" strokeWidth={STROKE} aria-hidden /> : <Eye className="size-4" strokeWidth={STROKE} aria-hidden />}
                </button>
              </div>
            )}
          </Field>
        ))}
      </div>
      <Button type="submit" form="password-form" className={cn(CTA, 'mt-4 h-11')} disabled={saving}>
        {saving && <Loader2 className="animate-spin" aria-hidden />}
        Update password
      </Button>
      <p className={cn(HINT, 'mt-2 max-w-sm')}>Signed in with Google, or forgot it? Sign out and use “Forgot password?” to set a new one.</p>
    </Section>
  )
}
