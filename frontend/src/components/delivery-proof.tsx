/* The link and notes a freelancer sent with a delivery, shown wherever the work is reviewed. */
import { ExternalLink } from 'lucide-react'
import { cn } from 'cn'

export function DeliveryProof({ url, notes, className }: { url: string | null; notes: string | null; className?: string }) {
  if (!url && !notes) return null
  return (
    <dl className={cn('min-w-0 divide-y divide-slate-900/[0.08] rounded-lg border border-slate-900/[0.1] text-left text-sm dark:divide-white/[0.08] dark:border-white/[0.12]', className)}>
      {url && (
        <div className="px-3 py-2.5">
          <dt className="text-xs font-medium text-muted-foreground">Link</dt>
          <dd className="mt-0.5">
            {/* The server only stores web links; anything else stays plain text. */}
            {/^https?:\/\//i.test(url) ? (
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-sm font-medium break-all text-indigo-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 dark:text-indigo-300"
              >
                {url}
                <ExternalLink className="ml-1 inline size-3.5 align-[-2px]" strokeWidth={1.5} aria-hidden />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span className="break-all">{url}</span>
            )}
          </dd>
        </div>
      )}
      {notes && (
        <div className="px-3 py-2.5">
          <dt className="text-xs font-medium text-muted-foreground">Delivery notes</dt>
          <dd className="mt-0.5 max-h-48 overflow-y-auto leading-relaxed break-words whitespace-pre-wrap text-foreground">{notes}</dd>
        </div>
      )}
    </dl>
  )
}
