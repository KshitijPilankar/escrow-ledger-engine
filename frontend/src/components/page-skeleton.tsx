import { cn } from 'cn'
import { Skeleton } from '@/components/ui/skeleton'
import { useWorkspaceTheme } from '@/lib/theme'

/** Loading shapes that match the page about to appear, so nothing jumps when its code arrives. */
export function WorkspacePageSkeleton({ path }: { path: string }) {
  return (
    <div className="space-y-6" aria-busy role="status">
      <span className="sr-only">Loading</span>
      <div className="space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-56" />
      </div>
      {path.startsWith('/contracts') ? (
        <>
          <Skeleton className="h-9 w-full max-w-md" />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-96 rounded-2xl" />
          </div>
        </>
      ) : path.startsWith('/settings') ? (
        <>
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </>
      )}
    </div>
  )
}

/** The whole signed-in frame while the session is being checked. */
export function WorkspaceSkeleton({ path }: { path: string }) {
  // Also shown before AppShell's code arrives, when nothing else has applied the theme yet.
  useWorkspaceTheme()
  // The role pickers have no sidebar: hold their empty canvas instead.
  if (/^\/(onboarding|demo)\/*$/i.test(path)) {
    return (
      <div className="min-h-svh bg-[#0B0B0F]" aria-busy role="status">
        <span className="sr-only">Loading</span>
      </div>
    )
  }
  return (
    <div className="min-h-svh bg-background">
      <div className="fixed inset-y-0 left-0 hidden w-60 space-y-2 border-r border-sidebar-border bg-sidebar p-3 lg:block" aria-hidden>
        <Skeleton className="mb-6 h-8 w-36" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-8 rounded-lg" />
        ))}
      </div>
      <div className="lg:pl-60">
        <div className="h-14 border-b" aria-hidden />
        <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <WorkspacePageSkeleton path={path} />
        </div>
      </div>
    </div>
  )
}

/** Dark hero shape shared by the inner marketing pages. SiteLayout paints the ground behind it. */
export function SitePageSkeleton() {
  // Barely lighter than the ground and still: a page that arrives quickly must not flash.
  const bar = 'rounded-lg border border-white/[0.05] bg-[#101015]'
  return (
    <div className="min-h-svh" data-nav-theme="dark" aria-busy role="status">
      <span className="sr-only">Loading</span>
      <div className="mx-auto max-w-[1320px] px-5 pt-40 sm:px-8" aria-hidden>
        <div className={cn(bar, 'h-4 w-32')} />
        <div className={cn(bar, 'mt-6 h-12 w-full max-w-2xl')} />
        <div className={cn(bar, 'mt-3 h-12 w-3/4 max-w-xl')} />
        <div className={cn(bar, 'mt-8 h-5 w-full max-w-md')} />
        <div className={cn(bar, 'mt-16 h-72 w-full rounded-3xl')} />
      </div>
    </div>
  )
}
