import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { session } from '@/lib/api'
import { resumeAfterGoogle } from '@/lib/google-auth'
import { preloadCurrentPage } from '@/lib/pages'
import { SessionProvider } from '@/lib/session-context'
import { captureTourFlag } from '@/components/tour/storage'
import App from './App'
import './index.css'

captureTourFlag()
resumeAfterGoogle(import.meta.env.BASE_URL)
session.start()
preloadCurrentPage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Strip the trailing slash Vite's base carries: routes are "/", "/contracts/42", … under /app. */}
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      {/* Every Framer Motion animation honours the OS "reduce motion" setting. */}
      <MotionConfig reducedMotion="user">
        <SessionProvider>
          <TooltipProvider delayDuration={300}>
            <App />
            <Toaster />
          </TooltipProvider>
        </SessionProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
)
