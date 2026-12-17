import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const BACKEND = process.env.ESCROW_BACKEND ?? 'http://localhost:8080'

// The SPA lives at /app/ in both modes:
//  - dev:  http://localhost:5173/app/  (Vite, HMR) with /api proxied to Spring Boot
//  - prod: http://localhost:8080/app/  (built into Spring's static/app, see SpaForwardController)
export default defineConfig({
  base: '/app/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // Same-origin from the browser's point of view, so the ESCROW_SESSION cookie
      // (HttpOnly, SameSite=Lax) and the X-CSRF-Token header flow unchanged.
      '/api': {
        target: BACKEND,
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: path.resolve(import.meta.dirname, '../src/main/resources/static/app'),
    emptyOutDir: true,
    sourcemap: false,
  },
})
