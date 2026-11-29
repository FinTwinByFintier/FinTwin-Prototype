# FinTwin

A financial digital twin that helps Jordanian MSMEs become financing-ready: onboarding, a dashboard built from their own data, what-if simulations and loan eligibility, in English and Arabic.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080; applies migrations and seeds the demo account)
- `pnpm run test` — engine unit tests + API integration tests
- `pnpm run db:migrate` / `pnpm run db:generate` — apply / create SQL migrations (lib/db/migrations)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- Required env: `DATABASE_URL`, `SESSION_SECRET` (see `.env.example`, `SETUP.md`)

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- DB schema: `lib/db/src/schema/index.ts`; migrations `lib/db/migrations`
- API contract: `lib/api-spec/openapi.yaml` (codegen → `lib/api-zod`, `lib/api-client-react`)
- Calculations + EN/AR engine messages: `lib/core/src`
- API routes: `artifacts/api-server/src/routes`; web pages: `artifacts/fintwin/src/pages`
- Frontend conventions: `docs/FRONTEND_GUIDE.md`

## Architecture decisions

- All scores/classification/simulation/eligibility run on the server (`@workspace/core`); the web app only displays results.
- Sessions: express-session stored in Postgres (`session` table), httpOnly cookie; user id always from the session.
- External services (registry, open banking, JoFotara, POS, Sanad, extraction, payments) are deterministic demo simulations labeled "Demo".
- Uploaded documents are stored in Postgres (bytea, ≤ 5 MB) so the app runs the same locally and on Replit.

## Product

_Describe the high-level user-facing capabilities of this app once they exist._

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
