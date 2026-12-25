/* Settings building blocks: hairline sections, segmented choices, labelled fields, toggle rows. */
import { useState, type ReactNode } from 'react'
import { cn } from 'cn'
import { Check, ChevronsUpDown } from 'lucide-react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { RULE } from '../overview/parts'

/** Muted copy. One step darker than --muted-foreground on alabaster, so small text stays AA on every ground. */
export const HINT = 'text-[13px] leading-relaxed text-pretty text-muted-foreground'

/** 40 px controls, hairline border, the same on inputs and the state picker. */
export const CONTROL = 'h-10 rounded-lg border-slate-900/[0.12] bg-white dark:border-white/[0.12] dark:bg-white/[0.02] placeholder:text-slate-400/75 dark:placeholder:text-zinc-500'

export function Section({ id, title, badge, description, tight, children }: { id: string; title: string; badge?: ReactNode; description?: ReactNode; tight?: boolean; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn('grid grid-cols-[minmax(0,1fr)] gap-5 border-t p-5 first:border-t-0 sm:p-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-10', tight && 'py-4 sm:py-5', RULE)}>
      <div>
        <div className="flex items-center gap-2">
          <h2 id={id} className="text-[15px] font-medium">
            {title}
          </h2>
          {badge}
        </div>
        {description && <div className={cn(HINT, 'mt-1')}>{description}</div>}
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
  hint,
  error,
  className,
  children,
}: {
  id: string
  label: string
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
  hint?: ReactNode
  error?: string
  className?: string
  inputClassName?: string
} & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'id' | 'className'>) {
  return (
    <Field id={id} label={label} hint={hint} error={error} className={className}>
      {(a11y) => <Input {...input} {...a11y} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} className={cn(CONTROL, inputClassName)} />}
    </Field>
  )
}

export function ToggleRow({ id, title, description, checked, disabled, onChange }: { id: string; title: string; description: ReactNode; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="-mx-3 flex items-start justify-between gap-6 px-3 py-3.5 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium">
          {title}
        </label>
        <div id={`${id}-note`} className={cn(HINT, 'mt-0.5 break-words')}>
          {description}
        </div>
      </div>
      <Switch id={id} aria-describedby={`${id}-note`} checked={checked} disabled={disabled} onCheckedChange={onChange} className="mt-0.5" />
    </div>
  )
}

export function Badge({ children }: { children: ReactNode }) {
  return <span className={cn('inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[11px] leading-4 font-medium text-foreground', RULE)}>{children}</span>
}

/** One choice out of a few. The picked segment is painted at once: no sliding pill and no colour fade to flicker. */
export function Segmented<T extends string>({ label, options, value, onChange, className }: { label: string; options: { id: T; label: string }[]; value: T; onChange: (id: T) => void; className?: string }) {
  function onKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + options.length) % options.length
    onChange(options[next].id)
    ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
  }
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-grid auto-cols-fr grid-flow-col gap-0.5 rounded-lg border border-slate-200/80 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-zinc-900', className)}>
      {options.map((o, i) => {
        const on = value === o.id
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring/60',
              on
                ? 'bg-white font-medium text-slate-950 shadow-xs ring-1 ring-slate-900/10 dark:bg-zinc-800 dark:text-white dark:ring-white/15'
                : 'text-slate-600 hover:text-slate-950 dark:text-zinc-400 dark:hover:text-white',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** A searchable list in place of a long menu: type to filter, arrows and Enter to pick. */
export function Combobox({ a11y, value, options, placeholder, search, onChange }: { a11y: { id: string }; value: string; options: string[]; placeholder: string; search: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          {...a11y}
          className={cn(CONTROL, 'flex w-full items-center justify-between gap-2 border px-3 text-left text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm')}
        >
          <span className={cn('truncate', !value && 'text-slate-400/75 dark:text-zinc-500')}>{value || placeholder}</span>
          <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 gap-0 border border-slate-900/[0.1] p-0 ring-0 dark:border-white/[0.12] dark:bg-[#16161d]">
        <Command className="bg-transparent" defaultValue={value}>
          <CommandInput placeholder={search} aria-label={search} />
          <CommandList className="max-h-60">
            <CommandEmpty>No match.</CommandEmpty>
            <CommandGroup>
              {options.map((o) => (
                <CommandItem
                  key={o}
                  value={o}
                  onSelect={() => {
                    onChange(o)
                    setOpen(false)
                  }}
                  className="[&>svg:last-child]:hidden"
                >
                  <span className="min-w-0 flex-1">{o}</span>
                  {o === value && <Check aria-label="Selected" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
