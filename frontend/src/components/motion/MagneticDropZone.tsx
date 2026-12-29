import { useId, useRef, useState, type DragEvent } from 'react'
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import { FileText, FileUp } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { formatBytes } from '@/lib/domain'

const PULL = 10

const state = {
  initial: { opacity: 0, transform: 'translateY(6px)' },
  animate: { opacity: 1, transform: 'translateY(0px)', transition: { duration: 0.18, ease: 'easeOut' as const } },
  exit: { opacity: 0, transform: 'translateY(-4px)', transition: { duration: 0.14, ease: 'easeOut' as const } },
}

/** A file drop area that leans toward the file being dragged over it. */
export function MagneticDropZone({ file, onFile, hint, note }: { file: File | null; onFile: (file: File | null) => void; hint: string; note?: string }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  // dragenter/leave fire for every child crossed; only the count reaching zero means "gone".
  const depth = useRef(0)
  const [over, setOver] = useState(false)
  const reduce = useReducedMotion()
  const x = useSpring(useMotionValue(0), { stiffness: 300, damping: 28 })
  const y = useSpring(useMotionValue(0), { stiffness: 300, damping: 28 })

  function release() {
    depth.current = 0
    setOver(false)
    x.set(0)
    y.set(0)
  }

  function follow(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    if (reduce) return
    const box = e.currentTarget.getBoundingClientRect()
    x.set(((e.clientX - box.left) / box.width - 0.5) * PULL * 2)
    y.set(((e.clientY - box.top) / box.height - 0.5) * PULL * 2)
  }

  return (
    <div
      data-dropzone
      data-over={over || undefined}
      onDragEnter={(e) => {
        e.preventDefault()
        depth.current++
        setOver(true)
      }}
      onDragOver={follow}
      onDragLeave={() => {
        if (--depth.current <= 0) release()
      }}
      onDrop={(e) => {
        e.preventDefault()
        release()
        const dropped = e.dataTransfer.files?.[0]
        if (dropped) onFile(dropped)
      }}
      className={cn(
        'rounded-xl border-2 border-dashed p-5 text-center transition-[scale,border-color,background-color] duration-150 ease-out motion-reduce:scale-100',
        over ? 'scale-[1.02] border-primary bg-accent/60' : 'border-border bg-muted/40',
      )}
    >
      <input
        ref={input}
        type="file"
        className="peer sr-only"
        id={id}
        onChange={(e) => {
          const picked = e.target.files?.[0]
          if (picked) onFile(picked)
          // The same file can be picked again after it was removed.
          e.target.value = ''
        }}
      />
      <motion.div style={{ x, y }}>
        <AnimatePresence mode="wait" initial={false}>
          {file ? (
            <motion.div key={`${file.name}-${file.size}`} {...state} className="flex items-center gap-3 text-left">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-card ring-1 ring-border">
                <FileText className="size-5 text-primary" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{file.name}</p>
                <p className="text-xs text-muted-foreground tabular">{formatBytes(file.size)}</p>
                {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()}>
                  Change
                </Button>
                <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onFile(null)}>
                  Remove
                </Button>
              </div>
            </motion.div>
          ) : (
            <motion.label key="empty" {...state} htmlFor={id} className="flex cursor-pointer flex-col items-center gap-2 rounded-lg">
              <span className="grid size-11 place-items-center rounded-full bg-card ring-1 ring-border">
                <FileUp className="size-5 text-primary" aria-hidden />
              </span>
              <span className="text-sm font-semibold">{over ? 'Release to attach' : 'Drop a file here or choose one'}</span>
              <span className="text-xs text-muted-foreground">{hint}</span>
            </motion.label>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
