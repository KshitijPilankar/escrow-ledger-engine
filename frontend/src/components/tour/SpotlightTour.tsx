/*
 * The spotlight layer: a dimmed screen with a rounded cutout around the step's target and a card beside it.
 * The cutout is a clip-path and the card moves by transform, so nothing here animates layout. It is a modal
 * dialog (focus trapped, Esc skips); clicks on the page behind it, the target included, do nothing.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { Dialog } from 'radix-ui'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { CTA } from '@/pages/app/shell-kit'
import type { TourStep } from './steps'

const EASE = [0.22, 1, 0.36, 1] as const
const CSS_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
const CARD_WIDTH = 352
const GAP = 14
const EDGE = 12
const PAD = 6
/** The sticky top bar: a target scrolled under it isn't visible. */
const TOP_BAR = 56
/** How long to wait for a lazy page to draw the target before showing the card without one. */
const FIND_TIMEOUT = 4000

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** `null` is "no target"; `undefined` is "still looking". */
type Target = Box | null

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), Math.max(min, max))

function findTarget(names: string[]): HTMLElement | null {
  for (const name of names) {
    for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
      const r = el.getBoundingClientRect()
      if (r.width > 0 && r.height > 0) return el
    }
  }
  return null
}

function scrollToTarget(el: HTMLElement, compact: boolean) {
  // The top bar and sidebar don't scroll.
  if (el.closest('header.sticky, aside')) return
  const r = el.getBoundingClientRect()
  const visible = r.top >= TOP_BAR + PAD && r.bottom <= window.innerHeight - EDGE
  // On a phone the card docks at the bottom, so the target goes to the top.
  if (compact) window.scrollBy({ top: r.top - TOP_BAR - GAP, behavior: 'instant' })
  else if (!visible) window.scrollBy({ top: r.top - Math.max(TOP_BAR + GAP, (window.innerHeight - r.height) / 2), behavior: 'instant' })
}

/** Follows the current step's target every frame, so late layout, scrolling and resizing all stay in step. */
function useTarget(step: TourStep, onRoute: boolean, compact: boolean) {
  const [state, setState] = useState<{ id: string; box: Target; vw: number; vh: number }>()

  useEffect(() => {
    let frame = 0
    let scrolled: HTMLElement | null = null
    const started = performance.now()
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const vw = document.documentElement.clientWidth
      const vh = window.innerHeight
      let box: Target = null
      if (step.targets) {
        const el = onRoute ? findTarget(step.targets) : null
        if (!el) {
          if (performance.now() - started < FIND_TIMEOUT) return
        } else {
          if (scrolled !== el) {
            scrolled = el
            scrollToTarget(el, compact)
          }
          const r = el.getBoundingClientRect()
          const x = clamp(r.left - PAD, 2, vw - 2)
          const y = clamp(r.top - PAD, 2, vh - 2)
          box = {
            x: Math.round(x),
            y: Math.round(y),
            w: Math.round(clamp(r.right + PAD, 2, vw - 2) - x),
            h: Math.round(clamp(r.bottom + PAD, 2, vh - 2) - y),
          }
        }
      }
      setState((prev) => {
        const same =
          prev && prev.id === step.id && prev.vw === vw && prev.vh === vh &&
          (prev.box === box || (prev.box && box && prev.box.x === box.x && prev.box.y === box.y && prev.box.w === box.w && prev.box.h === box.h))
        return same ? prev : { id: step.id, box, vw, vh }
      })
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [step, onRoute, compact])

  return state
}

/** A rounded rectangle as path commands. Every step emits the same commands, so clip-path can interpolate. */
function roundedRect({ x, y, w, h }: Box, radius: number) {
  const r = Math.min(radius, w / 2, h / 2)
  return `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`
}

function place(box: Target, vw: number, vh: number, height: number) {
  const width = vw < 640 ? vw - EDGE * 2 : CARD_WIDTH
  if (!box) return { x: (vw - width) / 2, y: Math.max(EDGE, (vh - height) / 2), width }
  const maxX = vw - width - EDGE
  const maxY = vh - height - EDGE

  if (vw < 640) {
    const below = box.y + box.h + GAP <= maxY
    const above = box.y - GAP - height >= EDGE
    return { x: EDGE, y: below || !above ? maxY : EDGE, width }
  }

  // Sidebar links: the card sits beside them.
  if (box.x + box.w <= 260) return { x: box.x + box.w + GAP, y: clamp(box.y - 8, EDGE, maxY), width }
  const x = clamp(box.x + box.w / 2 > vw / 2 ? box.x + box.w - width : box.x, EDGE, maxX)
  if (box.y + box.h + GAP <= maxY) return { x, y: box.y + box.h + GAP, width }
  if (box.y - GAP - height >= EDGE) return { x, y: box.y - GAP - height, width }
  return { x: maxX, y: maxY, width }
}

export function SpotlightTour({
  steps,
  index,
  compact,
  onIndex,
  onSkip,
  onFinish,
}: {
  steps: TourStep[]
  index: number
  compact: boolean
  onIndex: (next: number) => void
  onSkip: () => void
  onFinish: () => void
}) {
  const step = steps[index]
  const last = index === steps.length - 1
  const location = useLocation()
  const navigate = useNavigate()
  const still = useReducedMotion()

  const [path, query] = (step.route ?? '').split('?')
  const wanted = new URLSearchParams(query)
  const current = new URLSearchParams(location.search)
  const onRoute =
    !step.route ||
    ((location.pathname === path || location.pathname.startsWith(`${path}/`)) && [...wanted].every(([k, v]) => current.get(k) === v))

  // Once per step: pages may rewrite their own address (/disputes opens a case), which must not bounce.
  useEffect(() => {
    if (step.route && !onRoute) navigate(step.route, { replace: true })
  }, [step.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const found = useTarget(step, onRoute, compact)

  const card = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const h = card.current?.offsetHeight
    if (h && h !== height) setHeight(h)
  })

  const vw = found?.vw ?? document.documentElement.clientWidth
  const vh = found?.vh ?? window.innerHeight
  // While the next page loads, the cutout stays where it was.
  const box = found?.box ?? null
  const at = place(box, vw, vh, height)
  const settled = !!found && height > 0

  // The first placement jumps into position; later ones glide.
  const [glide, setGlide] = useState(false)
  useEffect(() => {
    if (!settled) return
    const frame = requestAnimationFrame(() => setGlide(true))
    return () => cancelAnimationFrame(frame)
  }, [settled])
  useEffect(() => {
    if (settled) next.current?.focus({ preventScroll: true })
  }, [settled])

  const move = still || !glide ? undefined : (property: string) => `${property} 220ms ${CSS_EASE}`
  const hole = box ?? { x: vw / 2, y: vh / 2, w: 0, h: 0 }
  const ring = box ? { x: hole.x - 2, y: hole.y - 2, w: hole.w + 4, h: hole.h + 4 } : hole
  const screen = `M0 0H${vw}V${vh}H0Z`
  const origin = box
    ? `${clamp(box.x + box.w / 2 - at.x, 0, at.width)}px ${clamp(box.y + box.h / 2 - at.y, 0, height)}px`
    : '50% 50%'
  const fade = { duration: still ? 0 : 0.2, ease: EASE }
  const leave = { opacity: 0, transition: { duration: still ? 0 : 0.16, ease: EASE } }

  return (
    <Dialog.Root open>
      <Dialog.Portal forceMount>
        <Dialog.Content
          forceMount
          data-tour-overlay
          className="fixed inset-0 z-[80] overflow-hidden outline-none"
          onEscapeKeyDown={(e) => {
            e.preventDefault()
            onSkip()
          }}
          onInteractOutside={(e) => e.preventDefault()}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <motion.div aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={leave} transition={fade}>
            <div
              className="absolute inset-0 bg-[rgba(15,23,42,0.55)]"
              style={{ clipPath: `path(evenodd, "${screen}${roundedRect(hole, 12)}")`, transition: move?.('clip-path') }}
            />
            <div
              className="absolute inset-0 bg-white/80 dark:bg-indigo-400/80"
              style={{ clipPath: `path(evenodd, "${roundedRect(ring, 14)}${roundedRect(hole, 12)}")`, transition: move?.('clip-path') }}
            />
          </motion.div>

          <div
            ref={card}
            className="absolute top-0 left-0"
            style={{ width: at.width, transform: `translate3d(${Math.round(at.x)}px, ${Math.round(at.y)}px, 0)`, transition: move?.('transform') }}
          >
            <motion.div
              data-tour-card
              className={cn(
                'relative max-h-[calc(100svh-24px)] overflow-y-auto rounded-xl border bg-popover p-4 text-popover-foreground shadow-xl dark:border-white/[0.12] dark:bg-[#16161d]',
                !settled && 'invisible',
              )}
              style={{ transformOrigin: origin }}
              initial={{ opacity: 0, scale: still ? 1 : 0.95 }}
              animate={settled ? { opacity: 1, scale: 1 } : { opacity: 0, scale: still ? 1 : 0.95 }}
              exit={leave}
              transition={fade}
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-muted-foreground tabular">
                  {index + 1} of {steps.length}
                </p>
                <Button variant="ghost" className="-mt-2 -mr-2 h-11 rounded-lg px-3 text-muted-foreground" onClick={onSkip}>
                  Skip for now
                </Button>
              </div>

              <motion.div key={step.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade} aria-live="polite">
                <Dialog.Title className="text-base leading-snug font-semibold text-balance">{step.title}</Dialog.Title>
                <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.body}</Dialog.Description>
              </motion.div>

              <div className="mt-4 flex justify-end gap-2">
                <Button variant="outline" className="h-11 min-w-20 rounded-lg active:scale-[0.97]" disabled={index === 0} onClick={() => onIndex(index - 1)}>
                  Back
                </Button>
                <Button ref={next} className={cn(CTA, 'h-11 min-w-24 active:scale-[0.97]')} onClick={() => (last ? onFinish() : onIndex(index + 1))}>
                  {last ? 'Finish' : 'Next'}
                </Button>
              </div>
            </motion.div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
