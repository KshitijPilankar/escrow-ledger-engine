/* Settings building blocks: hairline sections, labelled fields, toggle rows. */
import type { ReactNode } from 'react'
import { cn } from 'cn'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { RULE } from '../overview/parts'

/** Muted copy. One step darker than --muted-foreground on alabaster, so small text stays AA on every ground. */
export const HINT = 'text-[13px] leading-relaxed text-pretty text-muted-foreground'

/** 40 px controls, hairline border, the same on inputs and the state picker. */
export const CONTROL = 'h-10 rounded-lg border-slate-900/[0.12] bg-white dark:border-white/[0.12] dark:bg-white/[0.02]'

export function Section({ id, title, description, children }: { id: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn('grid grid-cols-[minmax(0,1fr)] gap-5 border-t p-5 first:border-t-0 sm:p-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10', RULE)}>
      <div>
        <h2 id={id} className="text-[15px] font-medium">
          {title}
        </h2>
        {description && <p className={cn(HINT, 'mt-1')}>{description}</p>}
      </div>
      <div className="min-w-0 max-w-2xl">{children}</div>
    </section>
  )
}

export function Grid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-5 sm:grid-cols-2', className)}>{children}</div>
}

/** Label, control, then the error or the hint. The control gets id, aria-invalid and aria-describedby from `a11y`. */
export function Field({
  id,
  label,
  optional,
  hint,
  error,
  className,
  children,
}: {
  id: string
  label: string
  optional?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  children: (a11y: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
}) {
  const note = error || hint ? `${id}-note` : undefined
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {optional && <span className="ml-1.5 font-normal text-muted-foreground">Optional</span>}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': note })}
      {note && (
        <p id={note} className={cn(HINT, 'mt-1.5', error && 'text-rose-700 dark:text-rose-300')}>
          {error || hint}
        </p>
      )}
    </div>
  )
}

export function TextField({
  id,
  label,
  value,
  onChange,
  onBlur,
  optional,
  hint,
  error,
  className,
  inputClassName,
  ...input
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  onBlur?: () => void
  optional?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  inputClassName?: string
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'id' | 'className'>) {
  return (
    <Field id={id} label={label} optional={optional} hint={hint} error={error} className={className}>
      {(a11y) => <Input {...input} {...a11y} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} className={cn(CONTROL, inputClassName)} />}
    </Field>
  )
}

export function ToggleRow({ id, title, description, checked, onChange }: { id: string; title: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-6 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium">
          {title}
        </label>
        <p id={`${id}-note`} className={cn(HINT, 'mt-0.5')}>
          {description}
        </p>
      </div>
      <Switch id={id} aria-describedby={`${id}-note`} checked={checked} onCheckedChange={onChange} className="mt-0.5" />
    </div>
  )
}
