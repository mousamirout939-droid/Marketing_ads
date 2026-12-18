# Project notes

Orbit — MERN digital marketing dashboard (React+Vite / Express / MongoDB Atlas-ready).

## Decisions worth remembering
- `server/src/app.js` is the app factory (used by tests); `server/src/server.js` only boots.
- Every Mongo query is scoped by `workspace` (owner's `_id`). Cross-workspace reads must 404.
- Derived KPIs live in `server/src/utils/metrics.js`; never store ratios in Mongo.
- Seed data is generated locally and flagged `demo: true`; no Google/Meta API is called.
- Local dev MongoDB is a pinned mongod 7.0.14 in `~/.cache/freecode-deps`, started by
  `scripts/ensure-mongo.sh` (no Docker available on this VM).
- Production preview: `bash scripts/start.sh` (Express serves `client/dist` + API on $PORT).
- Cookie flags are env-driven (`COOKIE_SECURE`, `COOKIE_SAME_SITE`) because the preview is
  http-only while real deployments need HTTPS cross-site cookies.
- React effects must never `return dispatch(...)` — returning the action object crashes
  React's cleanup on navigation. Use a block body.
- Demo login: demo@orbit.io / Demo1234! (recreate with `npm run seed`).
- Do **not** inline the JS bundle into `dist/index.html`. A ~900 kB document gets cut
  off by some preview/hosting proxies (reproduced: `content-length: 935894` but only
  139,521 bytes delivered, so `<body>` never arrives and the page is blank). Keep the
  normal Vite build: a ~6 kB shell plus `/assets/*.js|css`.
- `index.html` has a boot guard: loader markup, a capture-phase script error handler
  that reports the blocked file and its HTTP status after probing it, and a 6 s
  timeout card. `main.jsx` sets `data-mounted=1` on `#root`. Never a blank screen.
- `server/src/app.js` logs `[response] closed early` if a peer disconnects before a
  declared `Content-Length` is sent, so proxy truncation is visible in the logs.
- The real blank-preview cause was `X-Frame-Options: SAMEORIGIN` (helmet default):
  the preview panel embeds the app in a cross-origin iframe, so Chrome refused to
  render it. `frameguard: false` is required; do not re-enable it.
- The workspace sleep wipes `node_modules`, `client/dist` and the Mongo data. After
  waking, run `npm run seed` or the demo login returns 401. `scripts/start.sh`
  reinstalls deps and rebuilds automatically.
- Session transport: login/register return `token`; the client stores it in
  `localStorage['orbit-token']` and sends `Authorization: Bearer` (server accepts
  cookie OR bearer). Required because cross-origin preview iframes have third-party
  cookies blocked, which made login return 200 yet every follow-up call 401.
- The workspace sleeps after a few idle minutes; the first request after waking can
  hit the proxy before the server listens and return 502. The axios interceptor
  retries idempotent GETs twice (0.7s, 1.8s) and `errorMessage()` maps 502/503/504
  and network failures to plain-language text. Never show raw axios messages.
- Auth state: `Protected`/`GuestOnly` wait for `auth.initialized` (set when `fetchMe`
  settles), never for `status`. A failed login/register must set `status: 'ready'`;
  leaving it `'idle'`/`'loading'` unmounts the form and strands the user on
  "Preparing your workspace…". Auth thunks reject with `{ message, fields }` so the
  form can show server field errors inline.

## Visual layer
- 3D + colour effects live in `client/src/index.css` (`.scene`, `.tilt`, `.tilt-glare`,
  `.aurora-*`, `.orbit-stage`, `.feature-tile`, `.cta-aura`, `.gradient-text`) and
  `client/src/components/Tilt.jsx` (pointer tilt via CSS vars `--rx/--ry`, mouse only,
  disabled under `prefers-reduced-motion`). Hero section needs `isolate` so negative
  z-index aurora/orbit layers paint above the page background.

## Platform modules (forecast, integrations, outbox, activity)
- Forecast (`services/forecastService.js`): OLS linear trend on complete days ending
  yesterday; 80% prediction band; horizon/lookback 7–90. Simulator uses trailing
  `lookback` days including today, elasticity 0.85, spend moves 1:1 with budget floored
  at 0. `planShifts` must keep `baseById` separate from the mutated `state` copy.
- `POST /api/forecast/apply` (manager+) redistributes each affected channel's new
  total across its campaigns proportionally, calls `syncCampaignBudget`, logs
  `budget.shift_applied` and creates a system notification. Returns 400 if nothing moved.
- Integrations (`services/integrationService.js`, `services/connectors/*`): credentials
  encrypted AES-256-GCM via `utils/crypto.js`, `encryptedCredentials` has `select:false`,
  API returns only `credentialSummary` hints. `mode: sandbox` generates deterministic
  synthetic rows stored with `source: 'demo'` and campaigns flagged `demo:true`, names
  prefixed `[Sandbox]`; sandbox leads and conversions are whole counts (like the
  seeded demo data) so dashboard totals never show fractional leads. Never label
  sandbox rows `google_ads`/`meta_ads`. Live mode
  calls Google Ads REST v18 / Meta Graph v21 via global `fetch`.
- CSV import (`POST /api/integrations/import/csv`, manager+): requires campaign, channel,
  date; validates numbers; upserts metric rows as `source:'manual'`; optionally creates
  missing campaigns with budget = 125% of imported spend; re-import is idempotent.
- Email outbox: every email is an `EmailOutbox` doc. Transport is `smtp` when SMTP_HOST
  is set, else `console` (rendered + logged, marked sent). Budget alerts queue emails
  deduped per notification+recipient; weekly digest is queued Mondays (UTC) for
  owners/admins deduped by ISO week.
- Scheduler (`services/schedulerService.js`): setInterval (default 15 min, unref'd, 4s
  initial delay), skipped when `NODE_ENV=test` or `SCHEDULER_ENABLED=false`.
  `runScheduledJobs({now})` is directly callable in tests. Order: alerts → digest
  (Mondays) → `runAutoSyncs()` for live+autoSync integrations → deliver outbox.
- Activity log: `ActivityLog` docs written through `logActivity`/`logRequestActivity`.
  Never include secrets, passwords or tokens in summaries/meta.
- Tests: `api.test.js` uses DB `orbit_marketing_test`, `platform.test.js` uses
  `orbit_marketing_platform_test` (`MONGODB_URI_PLATFORM`) so parallel vitest files
  do not clash.
- Client routes: Planner (`/app/planner`), Integrations (`/app/integrations`, includes
  CSV import + outbox), Activity (`/app/activity`) are `React.lazy` chunks in `App.jsx`
  (all signed-in pages are lazy; `Layout` wraps `<Outlet/>` in `Suspense`).
- Onboarding tour: `components/OnboardingTour.jsx`, first-run flag
  `localStorage['orbit-tour-done']`. It only auto-opens on `/app/dashboard` (never
  hijacks a direct visit to another route). Replay via account menu or Settings →
  Appearance (`window` event `orbit:start-tour`).
- 2FA and refresh-token rotation are deliberately NOT implemented; Settings → Security
  says so plainly. Do not claim they exist.

## Verification
- `npm test` → 39 Vitest/Supertest tests in 2 files (16 API + 23 platform), JUnit at
  `test-results/junit.xml`.
- E2E: `npx playwright test` runs `e2e/smoke.spec.mjs` (6 tests, serial) against the
  seeded demo workspace. Config: `playwright.config.mjs` (starts `scripts/start.sh`
  unless running; override with `E2E_BASE_URL`; in this sandbox set
  `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium-headless-shell`). CI:
  `.github/workflows/ci.yml` (server tests, client build, e2e with mongo:7 service).
  e2e specs assume a seeded demo workspace; re-run `npm run seed` for a clean slate.
- Browser checks via `/opt/freecode-tools/node_modules/playwright` with
  `executablePath: '/usr/bin/chromium-headless-shell'` (no downloaded browsers).
  Simulate blocked third-party cookies with `--test-third-party-cookie-phaseout` and
  a cross-origin parent page on another port iframing `http://localhost:3000`.
- `Button` variants: `primary`, `secondary` (subtle), `ghost`, `danger` (rose gradient
  for destructive confirm actions). Toast text is in `[role="status"]`; newly added
  interactive bits carry `data-testid` attributes used by the e2e suite.
- Screenshots in `artifacts/` (new: planner, planner-apply-modal, planner-after-apply,
  integrations, integrations-connect-modal, integrations-sync-modal, integrations-csv,
  outbox, outbox-view, activity, activity-search, tour, tour-step6, `*-mobile`,
  `iframe-planner|integrations|activity`).
