import { use, useId, useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { animate, motion, useReducedMotion } from 'framer-motion'
import { Slider } from 'radix-ui'
import { cn } from 'cn'
import { EASE_OUT, GLIDE } from '@/lib/motion'
import { FOCUS } from '../how-it-works/kit'
import { LiveDrag } from './live'
import { MAX_TOTAL, MIN_TOTAL, clampTotal, rupees } from './plan'

/** A rupee figure that counts to its next value, or jumps to it during a slider drag. It writes to the node, so a drag never renders React once per frame. */
export function Rupees({ value, className }: { value: number; className?: string }) {
  const el = useRef<HTMLSpanElement>(null)
  const shown = useRef(value)
  const [first] = useState(() => rupees(value))
  const reduce = useReducedMotion()
  const { live } = use(LiveDrag)
  // Before paint, so during a drag the figure changes in the same frame as the thumb.
  useLayoutEffect(() => {
    const show = (n: number) => {
      shown.current = n
      if (el.current) el.current.textContent = rupees(Math.round(n))
    }
    if (reduce || live) return show(value)
    const run = animate(shown.current, value, { duration: 0.4, ease: EASE_OUT, onUpdate: show })
    return () => run.stop()
  }, [value, reduce, live])
  return (
    <span ref={el} className={cn('tabular-nums', className)}>
      {first}
    </span>
  )
}

interface SegmentedProps<T> {
  label: string
  options: readonly { value: T; text: string; name?: string }[]
  value: T
  onChange: (next: T) => void
  className?: string
}

/** One choice out of a few. The arrow keys move the choice, as in any radio group. */
export function Segmented<T extends string | number>({ label, options, value, onChange, className }: SegmentedProps<T>) {
  const id = useId()

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const now = options.findIndex((o) => o.value === value)
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (now + step + options.length) % options.length
    onChange(options[next].value)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus()
  }

  return (
    // `isolate` and no z-index on the buttons: the pill (z-0) stays behind every label (z-10) while it slides.
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className={cn('relative isolate grid gap-1 rounded-xl border border-white/[0.08] bg-[#0B0B0F] p-1', className)}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.name}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn('relative flex h-10 items-center justify-center rounded-lg px-2 text-sm font-medium whitespace-nowrap tabular-nums transition-colors duration-150 sm:h-9', FOCUS, on ? 'text-white' : 'text-zinc-400 hover:text-zinc-200')}
          >
            {on && (
              <motion.span
                layoutId={`${id}-pill`}
                layoutDependency={value}
                transition={GLIDE}
                className="absolute inset-0 z-0 border border-white/[0.1] bg-[#24242E]"
                style={{ borderRadius: 8 }}
                aria-hidden
              />
            )}
            <span className="relative z-10">{o.text}</span>
          </button>
        )
      })}
    </div>
  )
}

interface RangeProps {
  label: string
  valueText: string
  value: number
  min: number
  max: number
  step: number
  onChangeStart?: () => void
  onChange: (next: number) => void
}

/** A hairline track with a 16 px thumb. */
export function Range({ label, valueText, value, min, max, step, onChangeStart, onChange }: RangeProps) {
  const { setLive } = use(LiveDrag)

  function onPointerDown() {
    onChangeStart?.()
    setLive(true)
    // On the window, so the drag also ends when the pointer is released far from the track.
    const ended = new AbortController()
    const end = () => {
      ended.abort()
      setLive(false)
    }
    for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, end, { signal: ended.signal })
  }

  return (
    <Slider.Root
      value={[value]}
      min={min}
      max={max}
      step={step}
      onValueChange={([next]) => onChange(next)}
      onPointerDownCapture={onPointerDown}
      onKeyDownCapture={onChangeStart}
      // `pan-y`: a finger that lands on the track can still scroll the page.
      className="relative flex h-7 w-full cursor-pointer touch-pan-y items-center select-none"
    >
      <Slider.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-white/[0.1]">
        <Slider.Range className="absolute h-full bg-indigo-500" />
      </Slider.Track>
      <Slider.Thumb
        aria-label={label}
        aria-valuetext={valueText}
        className={cn(
          'relative block size-4 rounded-full border-4 border-indigo-500 bg-white transition-[box-shadow] duration-150 outline-none after:absolute after:-inset-4 after:rounded-full',
          'hover:ring-4 hover:ring-indigo-500/25 focus-visible:ring-4 focus-visible:ring-indigo-400/50',
        )}
      />
    </Slider.Root>
  )
}

const digitsOf = (text: string) => text.replace(/\D/g, '')

/**
 * The project total as a figure that can be typed over. Commas follow the Indian system while typing, a valid amount
 * applies at once, and an amount outside the range is only corrected when the visitor leaves the field.
 */
export function AmountField({ id, value, onChange }: { id: string; value: number; onChange: (next: number) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  /** Digits to the right of the caret: the one thing that stays true when commas move. */
  const tail = useRef<number | null>(null)
  /** The amount to go back to on Escape. */
  const before = useRef(value)

  const text = draft === null ? rupees(value).slice(1) : draft && Number(draft).toLocaleString('en-IN')
  const outside = draft !== null && (Number(draft) < MIN_TOTAL || Number(draft) > MAX_TOTAL)

  useLayoutEffect(() => {
    if (tail.current === null || !input.current) return
    let at = text.length
    for (let left = tail.current; left > 0 && at > 0; at--) if (text[at - 1] !== ',') left--
    if (text[at - 1] === ',') at--
    input.current.setSelectionRange(at, at)
    tail.current = null
  })

  function onType(e: ChangeEvent<HTMLInputElement>) {
    const { value: raw, selectionStart } = e.target
    // Anything after a decimal point is paise, which a plan does not use.
    const whole = digitsOf(raw.split('.')[0]).replace(/^0+/, '').slice(0, 7)
    tail.current = digitsOf(raw.slice(selectionStart ?? raw.length).split('.')[0]).length
    setDraft(whole)
    const next = Number(whole)
    if (next >= MIN_TOTAL && next <= MAX_TOTAL) onChange(next)
  }

  function settle() {
    if (draft) {
      before.current = clampTotal(Number(draft))
      onChange(before.current)
    }
    setDraft(null)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    // Deleting a comma would only bring it back: step over it, so the key reaches the digit behind it.
    const { selectionStart: at, selectionEnd } = e.currentTarget
    if (at !== null && at === selectionEnd) {
      if (e.key === 'Backspace' && text[at - 1] === ',') e.currentTarget.setSelectionRange(at - 1, at - 1)
      if (e.key === 'Delete' && text[at] === ',') e.currentTarget.setSelectionRange(at + 1, at + 1)
    }
    if (e.key === 'Enter') settle()
    if (e.key === 'Escape') {
      onChange(before.current)
      setDraft(null)
    }
  }

  return (
    <div>
      <div className="flex items-baseline border-b border-white/[0.12] pb-2 transition-colors duration-150 focus-within:border-indigo-400 hover:border-white/25 focus-within:hover:border-indigo-400">
        <span aria-hidden className="text-4xl leading-none font-semibold tracking-tight text-zinc-400 sm:text-[2.75rem]">
          ₹
        </span>
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={text}
          onFocus={() => {
            before.current = value
          }}
          onChange={onType}
          onBlur={settle}
          onKeyDown={onKeyDown}
          aria-describedby={`${id}-range`}
          aria-invalid={outside || undefined}
          className="ml-1 w-full min-w-0 bg-transparent text-4xl leading-none font-semibold tracking-tight text-white tabular-nums outline-none sm:text-[2.75rem]"
        />
      </div>
      {/* Always one line, so the warning never moves the slider. */}
      <p id={`${id}-range`} className={cn('mt-2 text-xs leading-5 tabular-nums transition-colors duration-150', outside ? 'text-amber-400' : 'text-zinc-400')}>
        {outside ? 'Enter an amount from ' : 'Type any amount from '}
        {rupees(MIN_TOTAL)} to {rupees(MAX_TOTAL)}
      </p>
    </div>
  )
}
