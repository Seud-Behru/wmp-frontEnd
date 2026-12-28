# WMP — Enterprise Work Management Platform (Frontend)

Frontend application for Simbatech Trading PLC's Work Management Platform (WMP), built with Next.js 15 (App Router), TypeScript (`strict: true`), Tailwind CSS, Zustand, TanStack React Query, React Hook Form + Zod, Lucide React, and Recharts, integrated with the Go REST backend (`/api/v1`).

---

## Setup & Running Locally

### 1. Environment Variables
Copy `.env.example` to `.env.local` (never commit `.env*` secret files):

```bash
cp .env.example .env.local
```

| Variable | Required | Default | Purpose |
|---|---|---|---|
| `API_ORIGIN` | Yes | `https://wmp-1.onrender.com` | Backend origin used server-side by the same-origin proxy at `/api/v1/*`. |
| `NEXT_PUBLIC_AI_MOCK` | No | `false` | Set `true` to enable the typed in-memory mock adapter for `/ai/*` until backend AI routes are deployed. Mock answers are labeled `[MOCK]`. |

Never store secrets, private keys, or auth tokens in `NEXT_PUBLIC_*` environment variables.

### 2. Install & Run
```bash
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000`. Unauthenticated requests redirect to `/login` (you can also register at `/register` and verify OTP at `/verify-otp`).

### 3. Run with Docker
```bash
# Production standalone container (forwards /api/v1/* to API_ORIGIN)
docker compose up --build

# Development hot-reload container
docker compose --profile dev up
```

---

## Same-Origin Auth Proxy & Deployment Settings

Backend refresh tokens are stored in `httpOnly`, `Secure`, `SameSite=Lax` cookies, which browsers do not forward across different sites. Every browser request therefore calls relative `/api/v1/...` with `credentials: 'same-origin'`, handled server-side by [src/app/api/v1/[...path]/route.ts](./src/app/api/v1/%5B...path%5D/route.ts):

- Forwards all HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`), request headers (including `Authorization` and `Cookie`), and request bodies to `${API_ORIGIN}/api/v1/*` with a 65s timeout (accommodating free-tier host wakeups).
- Strips upstream `Domain` cookie attributes and preserves `httpOnly` + `SameSite=Lax` so refresh-token rotation works on both `http://localhost:3000` (strips `Secure` only on local `http:`) and HTTPS production domains.

### Host Deployment Configuration
- **Next.js Standalone / Render Web Service / Docker**: Set `API_ORIGIN=https://wmp-1.onrender.com` in the server environment. Because proxying is handled by Next.js Route Handler `src/app/api/v1/[...path]/route.ts`, **no external edge rewrite rules are needed** as long as Node.js Next.js serves requests.
- **Vercel**: Set `API_ORIGIN` in Vercel Environment Variables (`Production` & `Preview`); the Route Handler handles `/api/v1/*` natively with zero extra `vercel.json` configuration.
- **Static/CDN Frontends behind Caddy or Nginx (if not running Next.js server)**: Proxy `/api/*` directly to `https://wmp-1.onrender.com` preserving `Host`, `Cookie`, and `Set-Cookie` headers (`proxy_pass https://wmp-1.onrender.com;` / `reverse_proxy https://wmp-1.onrender.com`).

---

## Regenerating API TypeScript Types

The OpenAPI specification snapshot lives at [docs/openapi.yaml](./docs/openapi.yaml). Whenever the backend contract changes:

1. Update `docs/openapi.yaml` from the backend repository (`github.com/Seud-Behru/wmp`).
2. Regenerate `src/lib/api/generated/schema.ts`:
   ```bash
   npm run gen:api
   ```
   This converts Swagger 2.0 to OpenAPI 3 via `swagger2openapi` and runs `openapi-typescript`. Commit both `docs/openapi.yaml` and `src/lib/api/generated/schema.ts`.

---

## Scripts, Quality Checks & Tests

```bash
# TypeScript strict check
npm run typecheck

# ESLint / Next.js lint
npm run lint

# Production build
npm run build

# Unit & React component tests (Vitest + Testing Library)
npm test

# End-to-end happy path (Playwright against built app with mocked /api/v1/*)
npm run build
npm run test:e2e
```

### Added Dev Dependencies (1-Line Justifications)
- `swagger2openapi` / `openapi-typescript`: Convert backend `docs/openapi.yaml` and generate strict TypeScript request/response types.
- `vitest` / `@vitejs/plugin-react` / `jsdom`: Fast TypeScript/React 19 unit and DOM test runner.
- `@testing-library/react` / `@testing-library/jest-dom` / `@testing-library/user-event`: User-centric component testing for Login, OTP, Assignee Picker, and Penalty Waive.
- `@playwright/test`: Browser end-to-end smoke test (`register -> verify -> login -> create task -> assign -> log work`).

---

## Security & Privacy Practices
- **In-memory access token only**: Access tokens live in Zustand memory (`src/lib/auth/tokenStore.ts`) and are refreshed via single-flight `POST /api/v1/auth/refresh` on page load or `401`. Nothing sensitive is stored in `localStorage` or `sessionStorage`.
- **No XSS sinks**: Task descriptions, comments, work logs, and notifications are rendered as plain React text (zero `dangerouslySetInnerHTML`).
- **CSP & Security Headers**: `next.config.ts` sets `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **Confidential Evaluation Data**: Late-submission penalty amounts and evaluator filters are never placed in URL query strings, toast notifications, analytics, or browser logs.

---

## Documentation
- [docs/frontend-integration-plan.md](./docs/frontend-integration-plan.md) — API contract audit, field mapping, and module checklist
- [PLAN.md](./PLAN.md) — Initial SRS modules → screens → routes map
- [NOTES.md](./NOTES.md) — Architectural notes
