# Changelog

All changes for the master-prompt upgrade, by phase. Branch: `feature/master-upgrade`.

## Decisions taken (and why behaviour changed)
- **Backend:** the web app previously called an external Python/Django API over an ngrok URL (not in this repo). Everything now runs on the repo's own Express + PostgreSQL API so the project is self-contained and imports into Replit. Features that depended on Django (auth, profile, open banking, scoring, lending, simulation, green scoring, receipts, report) were rebuilt on the new API.
- **Classification:** uses the master-spec rule (Medium ≥ 20 employees or ≥ 1,000,000 JOD; Small ≥ 5 or ≥ 100,000; else Micro). The previous code used sector-based revenue-only thresholds.
- **Formulas moved unchanged:** credit-readiness weights (35/25/20/20, new-loan penalty ≤ 15), green score points (38 + 5/source + 5 receipts + 5 sector + 8 solar + 5 efficiency), late-payment rule (amount × days ÷ 90, recovered next month), 12-month spread for one-off purchases, 15% / 5% utility savings, prescreening thresholds (DTI < 35 pass / < 40 marginal, ≥ 2 sources, ≥ 60% application completeness, green threshold 55).
- **Required changes to `simulate()`:** removed the hidden 2% monthly growth and the hardcoded Aug–Nov months (projection now starts next month, flat); a new hire affects only the new salary (previously the override applied to all staff); solar cost comes from the user's input (was 8,000 JOD); loan interest rate is entered by the user (the 2.75/5.5/6.5/7.5% tiers derived from the green score were invented rates).
- **Auth:** national-ID sign-up removed (the spec forbids requesting national IDs); email + password instead. The official Sanad logo was removed (no government logos).
- **Green recommendations:** the old client-side recommendation list contained invented percentages and was English-only; replaced by options derived from the real green-score rules (each shows its points).
- **Primary button text** is now dark on yellow (white on yellow failed contrast).

## Phase A — database, auth, profile API, server-side calculations, demo data
- `lib/core` (new): classification, monthly numbers (left over, months your cash lasts, 4-month flat projection, review warnings), estimate (orders × price × 4.33; cost ÷ price; cost ≥ price blocked), credit readiness + green scores with component breakdowns and "Why?" payloads, simulation engine (7 scenarios, free/premium), two loan products with eligibility (Jordan Kuwait Bank green loan, Cairo Amman Bank MSME loan), insights, deterministic demo data (registry 200001–200020, open banking banks/accounts/6 months of transactions/loans, JoFotara invoices, POS settlements, document extraction), EN/AR message catalog, config (`PREMIUM_PRICE_JOD`, consent versions, demo card).
- `lib/db`: full schema (users, session, password_resets, business_profiles, consents, connections, bank_accounts, transactions, existing_loans, documents, simulations, loan_applications, green_assessments), `numeric(14,3)` money, timestamps, SQL migrations + runner.
- `lib/api-spec`: OpenAPI for every route; Orval regenerated Zod (`lib/api-zod`) and client (`lib/api-client-react`).
- `artifacts/api-server`: email/password auth (bcrypt, httpOnly session cookie stored in Postgres, generic errors that never reveal whether an email exists), Sanad demo sign-in, forgot/reset password (one-time, 30-minute links; shown on screen in demo mode), profile GET/PUT with server-derived years/category and per-field sources, registry lookup gated by the registry consent, classification, estimate, connections and the open-banking accounts/select flow (imports only the selected accounts), JoFotara/POS (locked without registration), transactions, existing loans, documents (PDF/JPG/PNG ≤ 5 MB, demo extraction, apply only confirmed values), scores, insights, server-side PDF report in English or Arabic (IBM Plex Sans Arabic, right-to-left layout), green assessment, simulate (premium gate, saved runs, last 5), loan products/eligibility/applications (demo reference numbers), consents (grant/revoke with effects), account update/delete, demo upgrade (test card only), demo reset. Migrations + demo account created on start. Replit object-storage code removed (documents are stored in Postgres).
- Tests: 25 engine unit tests (`lib/core/src/core.test.ts`), 14 API integration tests (`artifacts/api-server/src/api.test.ts`).

## Phase B — onboarding (9 screens)
- New `/onboarding/:step` flow (registration, business, size, classification, consent, connect, numbers, assessment, review) in `artifacts/fintwin/src/components/onboarding/`. Saves on every Continue and resumes at the saved step; `?return=review` for edits from the review screen.
- Registry lookup only after the registry consent box; Verified-by-registry banner (Demo); "Change number"; unknown numbers can continue manually.
- Size: people you pay + "I know my numbers" / "Help me estimate" (live estimate card, cost ≥ price blocked); answers for both kept.
- Classification from the server with ranges and Why?.
- Data-sharing consent (shown once). Connect: Open Banking (bank → accounts → Sanad-style demo consent → import), JoFotara and POS (locked without registration), Digitize receipts (upload ≤ 5 MB → extraction review with confidence and edit → "Use these values"), "Become official" card for unregistered users, each source asks its own consent.
- Monthly numbers 7a (all fields with help/example/source tag) and 7b (one question at a time with a live server-computed estimate; materials never asked twice). Manual assessment shows only what's missing. Review with source tags, Edit links, formula, category and warnings; Confirm → Dashboard.
- Old onboarding components and the national-ID sign-up step removed.

## Phase C — dashboard, insights, report, profile and consent
- Dashboard rebuilt on `/scores`, `/insights`, `/transactions`, `/existing-loans`: Credit readiness and Green scores with per-component Why?, left over each month, months your cash lasts / "Your cash covers your costs", monthly costs breakdown, 4-month flat cash-flow chart, recent transactions (empty state otherwise), existing-loans card only when loans exist, data coverage, Smart insights (noticed / numbers / Why? / next step), Export report (server PDF in the current language), Edit financial profile, Run a simulation, Check loan eligibility. All sample widgets removed.
- Transactions page with source filters and counts.
- Profile: business details (recalculates category/scores), registration with registry re-lookup (unlocks JoFotara, POS and loans), account (name, email, language, password), plan, consents (dates, revoke with explained effects; revoking data processing offers account deletion), connected data (disconnect/remove), delete account.
- Green assessment rewritten bilingual and saved on the server (solar / efficient equipment feed the Green score); Green score page shows the official score and rule-based options.

## Phase D — simulation and loans
- Simulation: scenario picker (Hire, Revenue drop, Rent increase free; Late payments, New loan, Equipment, Seasonal slowdown Premium with lock + upgrade screen), 2–3 sliders each, plain-language result line, before/after cards, stable chart, server insights with Why?, "How this was calculated" with sources, disclosure, last 5 saved runs, guided tour (once, "Guide me" replays), Apply for a loan top and bottom.
- Upgrade screen: price from `PREMIUM_PRICE_JOD` ("Introductory pricing — coming soon" when unset); demo checkout accepts only 4242 4242 4242 4242 and stores nothing.
- Loans: two products only (Jordan Kuwait Bank green loan — "Criteria shown are illustrative; final terms are set by the bank."; Cairo Amman Bank MSME loan ≤ 1,500,000 JOD, ≤ 84 months incl. grace). Eligible / Almost eligible / Locked with met/unmet checklist and fix links; existing steps kept (product → profile review → form with Autofill (demo) → readiness check → submission). Submissions saved with a reference labeled "Demo submission — not sent to the bank". All CBJ and rate claims removed.
- My Loans lists demo applications and existing loans.

## Phase E — logo, UX consistency, Arabic/RTL
- Logo files in `artifacts/fintwin/public/`; navbar (32 px, icon only on small screens, dark-mode file on dark theme), footer, favicon and apple-touch icon in `index.html`; logo links to Home (signed out) or Dashboard (signed in).
- Navigation: Home, Dashboard, Simulation, Loans, English/عربي switch, theme switch, user menu (Profile, Edit financial profile, Reset demo data, Log out); active page highlighted; mobile menu. Footer links go to real pages (How it works, Data security, Supported integrations, Future vision, Terms, Privacy); About/Contact removed (no content available). New 404 page.
- Shared components: Why? popover, lock popover, Demo badge, source tags, amount input (commas, Arabic-Indic digits, rejects letters/negatives/e inline), loading/error-with-Retry/empty states, term tooltips.
- i18n: core + per-area translation files merged; `<html lang dir>` follows the language; IBM Plex Sans Arabic; language saved on the user and restored on load.
- Real dark theme palette (the previous `.dark` block duplicated the light colours).
- Investor Discovery (future-vision demo) translated, labeled as fictional sample data; its "express interest" form no longer stores anything.
- Route-level code splitting (main bundle ~1.6 MB → ~0.8 MB). Dialog/sheet close buttons and menus use logical (RTL-aware) positions.
- Replit: Linux x64 build binaries restored in `pnpm-workspace.yaml` (they had been excluded for Mac-only installs); migrations and the demo account are created on API start.

## Fixes after delivery (11 Nov 2026)
- **Login:** after a successful log-in the app could send the user back to the log-in page. The session cache was cleared in a way that detached the app's session state, and the router re-rendered before React Query delivered the new session. The session is now committed synchronously before navigating; only the other cached queries are dropped. Log-out now leaves the protected page first (no `?next=` bounce, no 401 refetches). Post-login navigation replaces the history entry so Back doesn't return to the form.
- **Naming:** "Sanad" is now "Sanad for Enterprises" (Arabic: "سند للمؤسسات") in every user-facing string; the long button label wraps on small screens.
- **Simulation — months your cash lasts:** temporary scenarios (late payments, revenue drop, seasonal slowdown) were judged on the first month alone, as if a one-month dip repeated forever (e.g. a late payment recovered next month showed "cash lasts about 5 months"). Cash is now walked month by month over the 4-month projection (cash available + each month's left over), and only a shortfall that continues after the scenario is extrapolated. For lasting changes (hire, rent, loan, equipment) the result is unchanged (cash ÷ monthly shortfall). A new insight, "A short dip your cash covers", shows the lowest cash point and month; its Why? lists each month's left over. Month parameters are shown as month names in English and Arabic. 5 new engine tests.
- **Simulation accuracy check:** every scenario was re-computed by an independent hand calculation (not using the engine) against the live API for 20 input sets — left over for each of the 4 months, monthly costs, credit and green scores, months your cash lasts and the cash warning — all match; the simulation's "before" credit score equals the dashboard's.
- **Production hosting:** `deploy/` scripts for an Ubuntu server reached by IP (nginx + systemd + PostgreSQL, Let's Encrypt IP certificate, ufw, SSH key-only, fail2ban, automatic security updates); see SETUP.md. The API can listen on localhost only (`HOST`), no longer sends `X-Powered-By`, and when demo mode is off the Forgot-password page says plainly that email reset isn't available yet.

## Dashboard, scores, plans and demo payments (29 Nov 2026)
Branch `feature/pricing-dashboard-checkout`.

### Decisions (temporary — for the team to confirm)
- **One Pro simulation = one press of "Run"** on a Pro scenario. The sliders recalculate on every move, so counting each calculation would use up the allowance in seconds. After "Run", that scenario stays open for 60 minutes (`PRO_SIMULATION_WINDOW_MINUTES`) at no extra charge.
- **Without a subscription**, the business size decides: Micro is free (core scenarios and statement sets, no Pro scenarios); Small and Medium pay as they go (3 JOD per Pro run, 5 JOD per statement set) with nothing included. Core scenarios are free for everyone.
- **Usage resets each calendar month (UTC).** Demo renewals are applied when billing is next opened; a size-class change takes effect at the renewal. A subscription with no saved card ends at its renewal date.
- **The demo account** is a Small business without a subscription and without a green assessment, so the paid buttons, the checkout and the "Find out your green score" prompt can all be tried. "Reset demo data" returns it to that state and clears its payments.
- `POST /api/account/upgrade` (old one-field demo upgrade) still works for existing callers and is marked deprecated; the web app no longer uses it.

### Dashboard (section 1)
- Top row: four key figures — Monthly sales, Left over each month, Cash runway (highlighted, largest), Monthly costs (breakdown under "Details").
- Cash flow chart full width and taller, with larger title, legend and axis labels.
- Scores below the chart; insights next; recent transactions, existing loans and data coverage at the bottom. Cards keep their own height and line up at the top; one card per row on phones.
- Smart insights show their key numbers in bold brand gold (a darker gold in light mode so it stays readable).

### Scores (section 2)
- Credit and green scores show only the number, a short label and the bar; "See how it's calculated" opens the components, weights and Why? (remembered per session).
- No green score until the green assessment is done: the API returns `green: null`; the dashboard and Green score page show "Find out your green score"; the green insight, the simulation's green line and the PDF report's green score are hidden; the Jordan Kuwait Bank green-score check says "Complete the green assessment" with a link.
- After the assessment: "Indicative score based on your answers. It is not a certified environmental assessment."

### Plans, Pro marker, checkout, billing (sections 3–6)
- Plans Micro (Free) 0 / Small 9 / Medium 25 JOD a month; 5 JOD per statement set and 3 JOD per extra Pro simulation for Small and Medium; Small includes 10 Pro simulations and 1 set, Medium 30 and 2. New `/plans` page (user menu and every upgrade prompt).
- `users.plan` is now micro | small | medium with `subscription_status` and `renewal_date`; migration `0001_billing` maps old plans (premium → Small, or Medium for medium businesses, active; free → the size plan). New tables `payments` and `usage_events`.
- Every paid action is checked on the server: Pro scenarios need an open run; the report PDF is a claimed set (POST), free GET only on Micro.
- `ProBadge` (gold crown "Pro", top-end corner, label "Paid feature") on Export report (dashboard and loans — new button on the loans page), Pro scenario cards and Run; "Included · N left" while the plan covers it.
- Step-by-step demo checkout: summary → card (masked, brand, Luhn, future expiry, hidden CVV that is never sent) → 6-digit code (demo 123456, 60 s resend, 3 attempts) → processing → receipt with PDF download, or failure with Try again. Saved demo card "Pay with •••• 4242" still asks for the code.
- Profile → Billing & usage: plan, status, renewal, Change plan / Cancel (stays active until renewal) / Keep subscription, this month's usage, saved card with Remove, history (20 per page, month filter, CSV with BOM for Arabic, receipts).
- "FinTwin Premium" removed everywhere (English and Arabic).
