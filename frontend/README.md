# Milestone Escrow: React frontend

Vite + React + TypeScript + Tailwind v4 + shadcn/ui, served by the Spring Boot app at `/app/`.

| Task | Command (from `frontend/`) |
|---|---|
| Install | `npm install` |
| Dev with HMR | `npm run dev` → http://localhost:5173/app/ (Spring Boot must run on :8080; `/api` is proxied) |
| Production build | `npm run build` → writes `../src/main/resources/static/app/`, then Spring serves http://localhost:8080/app/ |

- Backend contract: [API_CONTRACT.md](API_CONTRACT.md)
- Typed client: `src/lib/api.ts` (session cookie, CSRF refresh, Idempotency-Key, INR paise, relative dates, cross-tab sync, name book)
- Fonts: `public/fonts/` (Plus Jakarta Sans + Inter, variable woff2, both carry ₹ U+20B9; OFL in `OFL.txt`)
