/* The inputs the sign-in screen's forms share. */
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Eye, EyeOff } from 'lucide-react'
import { cn } from 'cn'
import { Input } from '@/components/ui/input'

export const FIELD =
  'h-11 rounded-xl border-white/[0.12] bg-[#0B0B0F] px-3 placeholder:text-[#7F7F8A] dark:bg-[#0B0B0F] hover:border-white/20 focus-visible:border-[#6366F1] focus-visible:ring-[#6366F1]/30'

/** A small text button, padded out to a 44px target without taking the room. */
export const TEXT_BUTTON =
  '-my-3 inline-flex min-h-11 items-center rounded-md text-xs font-medium text-zinc-300 underline decoration-white/20 underline-offset-4 outline-none hover:text-white focus-visible:ring-3 focus-visible:ring-ring/50 disabled:text-zinc-500 disabled:no-underline'

export function PasswordInput({ value, onChange, className, ...input }: { value: string; onChange: (v: string) => void } & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type'>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...input} type={show ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder="••••••••" className={cn(FIELD, 'pr-11', className)} required />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        aria-label={show ? 'Hide password' : 'Show password'}
        aria-pressed={show}
      >
        <AnimatePresence initial={false}>
          <motion.span
            key={show ? 'hide' : 'show'}
            className="[grid-area:1/1]"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.18 }}
          >
            {show ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  )
}

/** A stray space is easy to paste in and impossible to see behind the dots. Said, never trimmed. */
export function EdgeSpaceWarning({ value }: { value: string }) {
  if (value === value.trim()) return null
  return (
    <p role="status" className="text-xs font-medium text-amber-300">
      This password starts or ends with a space.
    </p>
  )
}

export function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null
  return (
    <motion.p id={id} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className="text-xs font-medium text-destructive">
      {children}
    </motion.p>
  )
}

export function FormError({ children }: { children: string }) {
  if (!children) return null
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      className="flex gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </motion.div>
  )
}
