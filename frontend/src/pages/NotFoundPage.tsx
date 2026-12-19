import { Link, useLocation } from 'react-router-dom'
import { Brand } from '@/components/brand'
import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  const { pathname } = useLocation()
  return (
    <div className="flex min-h-svh flex-col bg-background p-5 sm:p-8">
      <Brand />
      <main className="m-auto max-w-md py-16 text-center">
        <h1 className="text-3xl font-medium">Page not found</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          There is nothing at <span className="font-medium break-all text-foreground">{pathname}</span>. The link may be old or mistyped.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild className="h-10 rounded-full px-5">
            <Link to="/">Go to the home page</Link>
          </Button>
          <Button asChild variant="outline" className="h-10 rounded-full bg-card px-5">
            <Link to="/dashboard">Open the workspace</Link>
          </Button>
        </div>
      </main>
    </div>
  )
}
