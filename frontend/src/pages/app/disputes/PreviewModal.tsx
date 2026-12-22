/*
 * In-app preview of the delivered file. The bytes are fetched with the session cookie and re-typed from an
 * allowlist before they become a blob: URL: that URL runs with this app's origin, so an uploaded HTML or SVG
 * file must never keep its own type. Anything not listed here is download only.
 */
import { useEffect, useRef, useState } from 'react'
import { Download, ExternalLink, Loader2, X } from 'lucide-react'
import { cn } from 'cn'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { api } from '@/lib/api'
import { RULE, STROKE } from '../overview/parts'
import { PRESS } from '../workspace/press'

const TEXT = 'text/plain;charset=utf-8'
const PREVIEW_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  txt: TEXT,
  csv: TEXT,
  md: TEXT,
  json: TEXT,
}

const previewType = (name: string) => PREVIEW_TYPES[name.split('.').pop()?.toLowerCase() ?? '']

export const canPreview = (name: string | null) => !!name && !!previewType(name)

export interface PreviewFile {
  id: number
  name: string
}

function Body({ file, url, failed }: { file: PreviewFile; url: string; failed: boolean }) {
  if (failed)
    return (
      <p role="alert" className="max-w-xs px-6 text-center text-sm text-pretty text-muted-foreground">
        The preview could not be loaded. Close this and try again, or download the file.
      </p>
    )
  if (!url)
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Loading preview…
      </p>
    )
  if (previewType(file.name).startsWith('image/')) return <img src={url} alt={file.name} className="max-h-full max-w-full object-contain p-4" />
  // Text is dark on a transparent frame, so the frame is white in both themes.
  return <iframe src={url} title={file.name} className="size-full border-0 bg-white" />
}

function Viewer({ file }: { file: PreviewFile }) {
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const request = new AbortController()
    let made = ''
    fetch(api.deliverables.downloadUrl(file.id), { credentials: 'same-origin', signal: request.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Preview failed with ${res.status}`)
        return res.arrayBuffer()
      })
      .then((bytes) => {
        if (request.signal.aborted) return
        made = URL.createObjectURL(new Blob([bytes], { type: previewType(file.name) }))
        setUrl(made)
      })
      .catch(() => {
        if (!request.signal.aborted) setFailed(true)
      })
    return () => {
      request.abort()
      if (made) URL.revokeObjectURL(made)
    }
  }, [file.id, file.name])

  return (
    <>
      <div className={cn('flex flex-wrap items-center gap-2 border-b px-4 py-3', RULE)}>
        <div className="min-w-0 flex-1 basis-48">
          <DialogTitle className="truncate text-sm font-semibold">{file.name}</DialogTitle>
          <DialogDescription className="sr-only">File preview</DialogDescription>
        </div>
        {url && (
          <Button asChild variant="ghost" className={cn(PRESS, 'h-9 rounded-lg')}>
            <a href={url} target="_blank">
              <ExternalLink strokeWidth={STROKE} aria-hidden /> Open in new tab
            </a>
          </Button>
        )}
        <Button asChild variant="outline" className={cn(PRESS, 'h-9 rounded-lg')}>
          <a href={api.deliverables.downloadUrl(file.id)}>
            <Download strokeWidth={STROKE} aria-hidden /> Download
          </a>
        </Button>
        <DialogClose asChild>
          <Button variant="ghost" size="icon" className={cn(PRESS, 'size-9 rounded-lg')} aria-label="Close preview">
            <X strokeWidth={STROKE} aria-hidden />
          </Button>
        </DialogClose>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-100 dark:bg-[#0B0B0F]">
        <Body file={file} url={url} failed={failed} />
      </div>
    </>
  )
}

export function PreviewModal({ file, onClose }: { file: PreviewFile | null; onClose: () => void }) {
  // Opened by plain buttons, not a DialogTrigger, so focus is handed back by hand.
  const opener = useRef<HTMLElement | null>(null)

  return (
    <Dialog open={!!file} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={() => (opener.current = document.activeElement as HTMLElement | null)}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          opener.current?.focus()
        }}
        className="h-[calc(100dvh-2rem)] gap-0 overflow-hidden p-0 sm:max-w-4xl dark:bg-[#101015]"
      >
        {file && <Viewer key={file.id} file={file} />}
      </DialogContent>
    </Dialog>
  )
}
