import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, CreditCard, FileCheck2, Landmark, Pause, Play, RotateCcw, Timer, Wallet } from 'lucide-react'
import { cn } from 'cn'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { formatInr } from '@/lib/api'
import { EASE_OUT, LAUNCH_VIDEO_POSTER, LAUNCH_VIDEO_SRC } from './site-config'

const SCENE_MS = 3600
const AMOUNT = 5_000_000

const SCENES = [
  { key: 'lock', label: 'Lock', caption: 'Aarav locks ₹50,000 for the first milestone. It leaves the gateway and lands in an escrow account of its own.' },
  { key: 'deliver', label: 'Deliver', caption: 'Priya uploads the brand files. They are time-stamped and sealed, so the evidence can never change.' },
  { key: 'review', label: 'Review', caption: 'A 72-hour review window starts. Approve, ask for changes, or stay silent and it releases on its own.' },
  { key: 'release', label: 'Release', caption: 'Approved. Escrow pays Priya’s wallet in full, and a receipt is issued.' },
] as const

function Chip({ icon: Icon, label, value, lit }: { icon: typeof Landmark; label: string; value: string; lit: boolean }) {
  return (
    <motion.div
      animate={{ opacity: lit ? 1 : 0.45, scale: lit ? 1 : 0.97 }}
      transition={{ duration: 0.5, ease: EASE_OUT }}
      className={cn('flex min-w-0 flex-1 flex-col items-center gap-2 rounded-2xl border p-3 text-center sm:p-4', lit ? 'border-white/20 bg-white/[0.07]' : 'border-white/8 bg-white/[0.03]')}
    >
      <span className="grid size-9 place-items-center rounded-full bg-white/10">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="text-[11px] text-mist-3 sm:text-xs">{label}</span>
      <span className="text-sm font-medium tabular sm:text-base">{value}</span>
    </motion.div>
  )
}

function SceneBody({ scene, t }: { scene: number; t: number }) {
  switch (scene) {
    case 0:
      return (
        <div className="flex w-full items-center gap-2 sm:gap-4">
          <Chip icon={CreditCard} label="Gateway" value={t < 0.45 ? formatInr(AMOUNT) : '₹0.00'} lit={t < 0.5} />
          <div className="relative h-px w-10 shrink-0 bg-white/15 sm:w-20">
            <motion.span className="absolute -top-1 size-2 rounded-full bg-[#8b98ff] shadow-[0_0_14px_4px_rgba(139,152,255,0.6)]" animate={{ left: ['0%', '100%'] }} transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }} />
          </div>
          <Chip icon={Landmark} label="Escrow · Milestone 1" value={t < 0.45 ? '₹0.00' : formatInr(AMOUNT)} lit={t >= 0.45} />
        </div>
      )
    case 1:
      return (
        <div className="w-full max-w-md space-y-3">
          <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-4">
            <FileCheck2 className="size-5 text-[#8b98ff]" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">brand-identity-v1.zip</p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                <motion.div className="h-full bg-[#8b98ff]" initial={{ width: 0 }} animate={{ width: `${Math.min(100, t * 180)}%` }} />
              </div>
            </div>
            <span className="text-xs text-mist-3 tabular">4.2 MB</span>
          </div>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: t > 0.55 ? 1 : 0 }} className="flex items-center gap-2 text-sm text-emerald-200">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden /> Delivered and sealed
          </motion.p>
        </div>
      )
    case 2: {
      const hours = Math.max(0, Math.round(72 - t * 72))
      const r = 46
      const c = 2 * Math.PI * r
      return (
        <div className="flex items-center gap-6">
          <svg viewBox="0 0 120 120" className="size-32 sm:size-40">
            <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(237,237,243,0.1)" strokeWidth="6" />
            <circle cx="60" cy="60" r={r} fill="none" stroke="#8b98ff" strokeWidth="6" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * t} transform="rotate(-90 60 60)" />
            <text x="60" y="58" textAnchor="middle" fill="#ededf3" fontSize="22" fontWeight="500" className="tabular">
              {hours}h
            </text>
            <text x="60" y="76" textAnchor="middle" fill="#8e8e9f" fontSize="9">
              left to review
            </text>
          </svg>
          <ul className="space-y-2 text-sm">
            {['Approve & release', 'Request changes (2 max)', 'Silence → auto-release'].map((x, i) => (
              <motion.li key={x} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.25 }} className="flex items-center gap-2 text-mist-2">
                <Timer className="size-3.5 text-mist-3" aria-hidden /> {x}
              </motion.li>
            ))}
          </ul>
        </div>
      )
    }
    default:
      return (
        <div className="grid w-full max-w-2xl grid-cols-2 gap-3 sm:flex sm:items-center sm:justify-center sm:gap-4">
          <Chip icon={Landmark} label="Escrow" value={t < 0.35 ? formatInr(AMOUNT) : '₹0.00'} lit={t < 0.35} />
          <Chip icon={Wallet} label="Priya’s wallet" value={t < 0.35 ? '₹0.00' : formatInr(AMOUNT)} lit={t >= 0.35} />
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: t > 0.5 ? 1 : 0, y: t > 0.5 ? 0 : 12 }}
            className="col-span-2 flex items-center justify-between gap-3 rounded-2xl bg-alabaster p-3.5 text-ink sm:block sm:w-auto sm:p-4"
          >
            <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="size-3.5" aria-hidden /> Released
            </p>
            <p className="text-lg font-medium tabular sm:mt-1 sm:text-xl">{formatInr(AMOUNT)}</p>
            <p className="text-xs text-ink-2 sm:mt-2">Receipt ready</p>
          </motion.div>
        </div>
      )
  }
}

/** A self-playing product reel: four scenes with story-style progress, pause and restart. */
function ProductReel() {
  const reduce = useReducedMotion()
  const [scene, setScene] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const [playing, setPlaying] = useState(!reduce)
  const clock = useRef(0)

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const dt = now - last
      last = now
      clock.current += dt
      if (clock.current >= SCENE_MS) {
        clock.current = 0
        setScene((s) => (s + 1) % SCENES.length)
      }
      setElapsed(clock.current)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing])

  const t = Math.min(1, elapsed / SCENE_MS)
  const go = (i: number) => {
    clock.current = 0
    setScene(i)
    setElapsed(0)
  }

  return (
    <div className="relative flex min-h-[min(34rem,calc(100dvh-2rem))] w-full flex-col overflow-hidden bg-obsidian text-mist sm:aspect-video sm:min-h-0">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(70% 60% at 50% 110%, rgba(82,102,235,0.35), transparent 70%)' }} aria-hidden />
      <div className="relative flex gap-1.5 p-4 pr-12 sm:p-5 sm:pr-14">
        {SCENES.map((s, i) => (
          <button key={s.key} type="button" onClick={() => go(i)} className="group flex-1 text-left outline-none" aria-label={`Scene ${i + 1}: ${s.label}`}>
            <span className="block h-0.5 overflow-hidden rounded-full bg-white/15">
              <span className="block h-full bg-mist" style={{ width: i < scene ? '100%' : i === scene ? `${t * 100}%` : '0%' }} />
            </span>
            <span className={cn('mt-2 block text-[11px] transition-colors sm:text-xs', i === scene ? 'text-mist' : 'text-mist-3 group-hover:text-mist-2')}>
              {i + 1}. {s.label}
            </span>
          </button>
        ))}
      </div>

      <div className="relative flex flex-1 items-center justify-center px-5 py-4 sm:px-12 sm:py-0">
        <AnimatePresence mode="wait">
          <motion.div
            key={scene}
            className="flex w-full justify-center"
            initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
          >
            <SceneBody scene={scene} t={t} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* The caption reserves its longest height on phones, so the controls stay put between scenes. */}
      <div className="relative flex min-h-32 shrink-0 items-end gap-4 p-4 sm:min-h-0 sm:p-5">
        <AnimatePresence mode="wait">
          <motion.p key={scene} className="min-w-0 flex-1 text-sm leading-relaxed text-mist-2 sm:text-base" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {SCENES[scene].caption}
          </motion.p>
        </AnimatePresence>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => setPlaying((p) => !p)} className="grid size-9 place-items-center rounded-full bg-white/10 outline-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-ring/60" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause className="size-4" aria-hidden /> : <Play className="size-4" aria-hidden />}
          </button>
          <button type="button" onClick={() => go(0)} className="grid size-9 place-items-center rounded-full bg-white/10 outline-none hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-ring/60" aria-label="Restart">
            <RotateCcw className="size-4" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}

export function FilmModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 border-0 bg-obsidian p-0 text-mist ring-white/10 sm:max-w-4xl [&_[data-slot=dialog-close]]:z-10 [&_[data-slot=dialog-close]]:text-mist [&_[data-slot=dialog-close]]:hover:bg-white/10">
        <DialogTitle className="sr-only">Milestone Escrow product film</DialogTitle>
        <DialogDescription className="sr-only">A one-minute walk through locking, delivering, reviewing and releasing a milestone.</DialogDescription>
        {LAUNCH_VIDEO_SRC ? (
          <video className="aspect-video w-full bg-black" src={LAUNCH_VIDEO_SRC} poster={LAUNCH_VIDEO_POSTER ?? undefined} controls autoPlay playsInline />
        ) : (
          open && <ProductReel />
        )}
      </DialogContent>
    </Dialog>
  )
}
