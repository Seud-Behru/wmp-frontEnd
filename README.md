# WMP — Enterprise Work Management Platform (Frontend)

Frontend application for Simbatech Trading PLC's Work Management Platform (WMP), built to match the Stitch design exports (`stitch_wmp_enterprise_work_platform/`) and SRS (`SRS-WMP-001`).

## Tech Stack
- **Next.js 15 (App Router) + TypeScript (`strict: true`)**
- **Tailwind CSS** configured with Stitch design tokens (`#5146D8` primary, `#F8F9FB` background, `#FFFFFF` surface, `#E7E9EE` hairline borders, `Inter` + `JetBrains Mono`)
- **Zustand** + **TanStack React Query** wired to a client-side mock adapter (`src/lib/api/`, `src/lib/store/`, `src/lib/mock/`)
- **React Hook Form + Zod** for form validation
- **Lucide React** for iconography
- **Recharts** for workload, KPI, and skill analytics visualizations

## Quick Start

```bash
npm install
npm run dev
```

Or run with Docker:

```bash
# Production standalone container
docker compose up --build

# Development hot-reload container
docker compose --profile dev up
```

Open `http://localhost:3000`. Use the top-bar **Persona / Role Preview Switcher** or `/login` to test RBAC across `Owner`, `Manager`, `Team Lead`, `Member`, `Guest`, and `Viewer`.

## Scripts
- `npm run dev` — Start local development server
- `npm run build` — Build production bundle
- `npm run typecheck` — Run `tsc --noEmit`
- `npm run lint` — Run Next.js ESLint checks

## Documentation
- [PLAN.md](./PLAN.md) — Mapping of SRS modules → Stitch screens → components → routes
- [NOTES.md](./NOTES.md) — Architectural notes and SRS vs. design conflict resolutions
