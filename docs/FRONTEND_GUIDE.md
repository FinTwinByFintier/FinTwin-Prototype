# FinTwin web app — conventions

Read this before touching `artifacts/fintwin`. It is the contract every page follows.

## Architecture
- **API:** Express in `artifacts/api-server`, all routes under `/api`, session cookie (httpOnly). Locally Vite proxies `/api` → `http://localhost:8080`; on Replit the path router does it.
- **Calculations live on the server.** `lib/core` (`@workspace/core`) holds the engine (classification, scores, simulate, loans, insights) and is executed by the API. The web app may import **types, constants and the i18n catalogs** from `@workspace/core`, but must **never call calculation functions** (`creditScore`, `greenScore`, `simulate`, `evaluateEligibility`, `monthlyBreakdown`, `determineCategory`, `estimateSales`, `buildInsights`, `runway`…). Every number shown comes from an API response or the user's saved data.
- **Client:** `src/lib/api.ts` — `api.*` functions for every endpoint, `qk` query keys, `PROFILE_DERIVED_KEYS` to invalidate after any profile/data change. Use `@tanstack/react-query` (`useQuery`, `useMutation`).
- **Auth:** `useAuth()` from `src/context/AuthContext.tsx` → `{ user, me, setSession, logout }`. Protected routes are wrapped in `App.tsx`.
- **Language:** `useLanguage()` → `{ lang, isRTL, setLanguage }`. **Theme:** `useTheme()`.

## Shared components (`src/components/common`)
| Component | Use for |
|---|---|
| `WhyButton why={...} title=...` | Every score, insight, estimate, warning and locked item. The API returns `why: { inputs, rule }` objects. |
| `useMsg()` / `MsgText msg={...}` | Render engine messages `{ key, params }` (numbers pre-formatted). |
| `LockedHint reason unlock action` | Lock icon + popover: why locked + how to unlock. |
| `DemoBadge` | Label every simulated thing (registry, open banking, JoFotara, POS, payments, extraction, Sanad). |
| `SourceTag info={profile.fieldSources[field]}` | Show where a value came from (Entered / Estimated / Registry (Demo) / Bank (Demo) / From document → links to file). |
| `NumberField` | Every amount input: accepts commas & Arabic-Indic digits, rejects letters/negatives/e inline, ≤3 decimals. Has label, one-line help, example, suffix. |
| `LoadingState`, `ErrorState onRetry`, `EmptyState`, `QueryBoundary` | A loading state for every fetch, an empty state for every list, an error state with Retry for every failure. |
| `Term id="credit" | "green" | "leftover" | "runway"` | The four standard terms with a plain-language tooltip. Always use these exact terms. |
| `Logo` | Logo image (dark-mode file on dark theme). |

Toasts: `const { toast } = useToast()` from `@/hooks/use-toast` — show a success toast for **every save**.

## Formatting (`src/lib/format.ts`)
- `formatMoney(n)` → "1,250 JOD" / "1,250 أ.د" (no decimals on dashboards). Western digits always.
- `formatDate(d)` → "10 Nov 2026". `formatMonth('2026-12')` → "Dec 2026".
- `formatNumber`, `formatPercent`, `parseAmount` (inputs).

## i18n
- `react-i18next`; **every visible string goes through `t()`** — no English literals in JSX.
- Engine keys (`why.*`, `insight.*`, `sim.*`, `loans.*`, `score.*`, `classification.*`, `warning.*`, `extraction.*`) are already translated in `lib/core/src/i18n/{en,ar}.ts`.
- Page strings go in **your own area file**: `src/i18n/locales/en/<area>.json` and `src/i18n/locales/ar/<area>.json` with a unique top-level namespace (e.g. `{"ob": {...}}`). They are merged automatically. Keep en and ar files with identical key sets.
- Arabic terms: المبيعات الشهرية، تكلفة المواد، المصاريف الشهرية الثابتة، المبلغ المتوفر الآن، أقساط القروض الشهرية، المتبقي كل شهر، مؤشر الجاهزية الائتمانية، المؤشر الأخضر.

## RTL & layout
- Use logical Tailwind classes only: `ms-/me-/ps-/pe-/start-/end-/text-start/text-end/border-s/border-e/rounded-s/rounded-e`. Never `ml-/mr-/pl-/pr-/left-/right-/text-left/text-right`.
- Directional icons (ArrowRight, ChevronRight, ArrowLeft…) get `className="rtl-flip"`.
- Must work at 375 px wide and on desktop; no horizontal overflow.

## Accessibility
- Every input has a `<Label htmlFor>`; keyboard focus is visible; dialogs (Radix) close with Esc; contrast readable in light and dark (`bg-card`, `text-foreground`, `text-muted-foreground`; avoid hard-coded grays like `text-gray-600`, prefer theme tokens; if you use colored text add a `dark:` variant).

## Charts (recharts)
- Fixed height, stable axis domains (don't let the y-axis jump while sliders move), `isAnimationActive` only on first render, never re-mount the chart when inputs change (keep the same component instance; update data). Debounce slider-driven API calls ~150 ms.

## Honesty rules
- No fake numbers, no sample content presented as the user's. If there is no data, show an empty state or hide the widget.
- Never request or store real passwords for third parties, national IDs or card numbers. Sanad / bank sign-in screens are simulated and say "Demo — do not enter real credentials".
- No official government or bank logos. Bank names as plain text only.
- Missing legal or commercial information becomes a clearly marked placeholder.

## Verifying your work
- `cd artifacts/fintwin && npx tsc -p tsconfig.json --noEmit` (filter output to your files while other areas are being rewritten).
- API is at `http://localhost:8080/api` (log in via `POST /api/auth/sanad-demo` with curl to inspect real payloads).
