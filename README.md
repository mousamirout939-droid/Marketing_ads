# Orbit — Digital Marketing Campaign Management Dashboard

A production-style MERN application for running digital marketing campaigns: campaigns,
daily metrics, budgets with automated alerts, leads, audiences, channel comparison,
rule-based insights, reports, notifications and team permissions.

Built with **React 18 + Vite**, **Express 4**, **MongoDB + Mongoose**, **Redux Toolkit**,
**Tailwind CSS**, **Recharts** and **JWT/bcrypt**.

> **Demo data disclosure:** the seeded workspace contains realistic *generated* records,
> flagged `demo: true` in MongoDB. The UI labels them as sample data. **No Google Ads or
> Meta Ads API is called.** Integration adapters are scaffolded only.

---

## Quick start

```bash
# 1. Install dependencies (root, server and client)
npm install
npm run install:all

# 2. Configure environment
cp .env.example .env        # set MONGODB_URI + JWT_SECRET

# 3. Start a local MongoDB if you do not have one, and seed the demo workspace
npm run seed                # downloads a pinned mongod into ~/.cache, then seeds

# 4. Run the API (5000) and the Vite client (5173) together
npm run dev
```

Open <http://localhost:5173>. The login form is pre-filled with the demo account:

| Field | Value |
| --- | --- |
| Email | `demo@orbit.io` |
| Password | `Demo1234!` |

One-process production preview (Express serves the built client and the API on one port):

```bash
npm run build
PORT=3000 npm start
```

### Using MongoDB Atlas

1. Create a free M0 cluster and a database user.
2. Allow your IP (or `0.0.0.0/0` for a hosted service).
3. Copy the connection string into `MONGODB_URI`, e.g.
   `mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/orbit_marketing?retryWrites=true&w=majority`.
4. Run `npm run seed --prefix server` once to create the demo workspace.

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts local MongoDB (if needed), API and Vite dev server |
| `npm run seed` | Ensures MongoDB, then rebuilds the demo workspace |
| `npm run build` | Builds the React client into `client/dist` |
| `npm start` | Production-style server on `$PORT` (API + static client) |
| `npm test` | Server integration tests (Vitest + Supertest) with a JUnit report |
| `npm run test:e2e` | Playwright end-to-end smoke suite (starts the app on :3000 if needed) |
| `npm run test:e2e:install` | One-time Chromium download for Playwright |
| `npm run check` | Syntax-check the server entry and build the client |
| `npm run seed --prefix server` | Seeds only, without starting the API |

---

## Project structure

```
.
├── client/                       React + Vite front end
│   ├── src/
│   │   ├── components/           UI kit, layout shell, chart components
│   │   ├── lib/app.js            Axios instance, Redux store/slices, data hooks, formatters
│   │   ├── pages/                Landing, Auth, Dashboard, Campaigns, Analytics, Leads,
│   │   │                         Budgets, Audiences, Channels, Insights, Reports, Team, Settings
│   │   ├── App.jsx               Routes + protected/guest guards
│   │   └── index.css             Design tokens, component classes, dark theme
│   ├── tailwind.config.js        Palette, type scale, animation tokens
│   └── vite.config.js            Dev proxy to :5000, preview host allow-list
├── server/                       Express API
│   ├── src/
│   │   ├── config/               env loading, Mongo connection
│   │   ├── controllers/          auth, campaigns, leads, audiences, budgets,
│   │   │                         dashboard/analytics/channels/insights, reports,
│   │   │                         team, notifications, settings
│   │   ├── middleware/           JWT auth + role gates, zod validation, errors
│   │   ├── models/               User, Campaign, CampaignMetric, Lead, Audience,
│   │   │                         Budget, Notification, TeamMember
│   │   ├── routes/               REST route tables per resource
│   │   ├── services/             analytics aggregation, budgets/alerts, insights,
│   │   │                         PDF/Excel/CSV reports, demo seeding
│   │   ├── utils/                metrics, date ranges, pagination, constants, errors
│   │   ├── validators/           zod schemas
│   │   ├── app.js                Express app (helmet, CORS, rate limits, static SPA)
│   │   ├── server.js             Entry point with graceful shutdown
│   │   └── seed.js               Demo workspace seeder
│   └── tests/api.test.js         16 integration tests
├── scripts/                      ensure-mongo, start, test helpers
├── docs/API.md                   Endpoint reference
└── artifacts/                    Verification screenshots from Playwright
```

---

## What is implemented

**Auth & security**
- Register / login / logout with JWT (httpOnly cookie *and* `Authorization: Bearer` support).
- bcrypt password hashing (cost 12), password reset tokens hashed with SHA-256 and expiring in 30 minutes.
- Zod validation on every write; consistent JSON error envelope with field-level `details`.
- Rate limiting on auth and API routes, Helmet headers, strict CORS allow-list.
- **Workspace isolation:** every query is scoped by `workspace`; cross-workspace reads return 404.
- Role gates: `owner > admin > manager > viewer` enforced by middleware.

**Campaigns & metrics**
- Full CRUD, search, status/channel filters, sorting and pagination.
- Daily `CampaignMetric` records roll up into CTR, CPC, CPM, CPA, CPL, conversion rate, ROAS and ROI.
- Pause/activate/complete status transitions, comparison endpoint, audience and owner assignment.
- Creating or editing a campaign keeps its budget allocation in sync.

**Budgets & alerts**
- Allocations per campaign/period with live spend from metrics.
- Utilisation, remaining, daily pace, projected close and projected overrun.
- Automatic, deduplicated alerts at the configured threshold (default 80%) and at 100%.

**Leads, audiences, team**
- Lead pipeline with stages, assignment, notes, deal value, win conversion and notifications.
- Audience segments with demographics, devices, estimated size and campaign attachments.
- Team invitations with generated temporary passwords, role changes, campaign assignment,
  deactivation on removal, and a visible permissions matrix.

**Analytics & insights**
- Range filters (today/7/30/90 days), channel breakdown, funnel, radar efficiency, campaign table.
- Interactive spend vs revenue, trend charts and a client-side ROI calculator.
- Rule-based recommendations (high CPA, low CTR, negative-ROI channels, budget overruns, stale leads)
  with an account health score.

**Reports**
- Server-rendered **PDF** (pdfkit), **Excel** (exceljs, four sheets) and **CSV** exports,
  scoped by range and channel, never crossing workspace boundaries.

**Build note — keep the document small**
`npm run build` is a normal Vite build: a ~6 kB `index.html` plus hashed files in
`/assets/`. Do not inline the bundle into the document. A single-file build was tried
and caused blank pages: the app became a ~936 kB HTML response and a hosting proxy
truncated it mid-script, so `<body>` never reached the browser. The shell is served
`Cache-Control: no-store`; hashed assets are cached for a year.

**UI**
- Premium indigo/violet SaaS design, Sora + Instrument Sans typography.
- Responsive dark sidebar, mobile drawer, light/dark theme, toasts, dialogs,
  skeleton loaders, empty and error states, keyboard focus styles.

---

## Testing

```bash
npm test                 # 39 API + platform tests (Vitest + Supertest)
npm run test:e2e         # 6 Playwright smoke tests against the seeded demo workspace
```

Unit/integration suites (two files, separate databases so they can run in parallel):

- `server/tests/api.test.js` (16 tests) — authentication and sessions, invalid credentials,
  validation errors, viewer permission denial, campaign CRUD with auto-budget creation,
  cross-workspace isolation, analytics maths, budget alerts, lead conversion, notification
  read state, PDF/Excel/CSV reports and the insights engine.
- `server/tests/platform.test.js` (23 tests) — AES-256-GCM credential encryption, the
  revenue forecast, the budget-shift simulator (elasticity, over-shift capping, viewer
  lock-out) and its apply step (proportional split, linked budget sync, activity log),
  integration provider metadata, live credential validation and masking, sandbox
  connect/test/sync for Google Ads and Meta Ads (rows stored as `source: 'demo'`),
  CSV import with line-level error reporting and idempotent re-imports, budget-alert
  emails, outbox delivery and retries, the deduped weekly digest, the scheduler pass
  (digest on Mondays only) and the activity log filters, pagination and isolation.

Latest run: **39/39 passing** (report at `test-results/junit.xml`).

End-to-end smoke suite (`e2e/smoke.spec.mjs`, serial, real login form):

1. first-visit tour opens once, can be skipped, and all 14 signed-in routes render with no overflow;
2. Planner shows forecast KPIs and an 80% confidence range, simulates a budget shift and applies it to real campaign budgets;
3. Integrations connect Google Ads in sandbox mode, test, sync synthetic rows and import a CSV (valid + invalid line);
4. email outbox sends a test email, queues the weekly digest, processes the queue and filters sent mail;
5. activity log shows the budget shift, sync and CSV import, and filters by action group and search;
6. the tour can be replayed from the account menu and Settings and closes with Escape.

CI (`.github/workflows/ci.yml`) runs both suites plus the client build with a `mongo:7` service.
Screenshots from manual browser verification are in `artifacts/` (desktop, mobile, dark mode,
cross-origin iframe with third-party cookies blocked).

---

## Deployment

### Option A — single service (Render)

`render.yaml` is included. Create a Render **Web Service**, connect the repository, then set:

| Variable | Value |
| --- | --- |
| `MONGODB_URI` | your Atlas connection string |
| `JWT_SECRET` | long random string |
| `CLIENT_ORIGIN` | `https://your-service.onrender.com` |
| `COOKIE_SECURE` | `true` |
| `COOKIE_SAME_SITE` | `none` (only if the API and UI are on different sites; `lax` works for same-site) |
| `NODE_ENV` | `production` |

Build: `npm install && npm run install:all && npm run build`
Start: `node server/src/server.js` (Express serves `client/dist`).

### Option B — split Vercel (client) + Render (API)

1. Deploy the API to Render as above, with `CLIENT_ORIGIN=https://your-app.vercel.app`,
   `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`.
2. On Vercel, set the project root to `client`, build command `npm run build`, output `dist`.
3. Set `VITE_API_URL=https://your-api.onrender.com/api` in Vercel → redeploy.

`vercel.json` at the repository root provides a static build of `client/dist`
and an SPA rewrite; delete it if you import the `client` folder directly.

> Cross-site cookies require HTTPS on both hosts. If login appears to succeed but the
> session is not persisted, verify `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true`.

### Option C — MongoDB Atlas only

Atlas is the database for every option above; no schema migration is needed.

---

## API

See [docs/API.md](docs/API.md) for every endpoint, query parameter, payload and response.
Health check: `GET /api/health`.

---

## Planner, integrations, outbox and activity log

These modules go beyond the original demo dashboard. Here is exactly what each one does
and where its limits are.

### Planner & forecast (`/app/planner`)
- Projects daily revenue, spend, leads and conversions with an ordinary least-squares
  trend over the last 14/30/60/90 complete days, for the next 14/30/60/90 days, with an
  80% prediction band. **It is a statistical extrapolation**, not a causal model.
- Budget-shift simulator: move campaign budget between channels and see the modelled
  impact. Spend moves one-for-one with budget (floored at zero) and revenue/leads follow
  a spend elasticity of 0.85 (diminishing returns). Over-shifts are capped at the source
  channel's campaign budget with a visible warning.
- **Apply** (manager, admin, owner) redistributes each affected channel's new total
  across its campaigns in proportion to current budgets, syncs the linked budget record
  (which can reset alert thresholds), logs a `budget.shift_applied` activity entry and
  notifies the workspace. Nothing is saved until Apply is confirmed.

### Integrations (`/app/integrations`)
- **Google Ads** (REST v18) and **Meta Ads** (Graph API v21) connectors. Each connection
  runs in `sandbox` or `live` mode.
- `sandbox`: no credentials, no external request. Syncs generate deterministic synthetic
  rows stored with `source: 'demo'`, campaigns flagged `demo: true` and named `[Sandbox] …`.
  They are never presented as platform data.
- `live`: requires real credentials (developer token + access token or OAuth trio for
  Google; system-user token for Meta). Credentials are encrypted with AES-256-GCM before
  storage, never returned by the API (only masked hints such as `••••7788`), and only
  owners/admins can change them. Live syncs call the provider APIs and store rows as
  `source: 'google_ads' | 'meta_ads'`. **Live mode is implemented against the documented
  APIs but has not been exercised against a real ad account from this sandbox.**
- **CSV import** (manager+): upload or paste daily metrics; rows are validated line by
  line, stored as `source: 'manual'`, and re-imports update the same campaign/date rows.
  Missing campaigns can be created automatically.
- A **source breakdown** shows how many metric rows came from demo, CSV and live APIs,
  and every sync/import is written to the sync log.

### Email outbox & scheduler (`/app/integrations`)
- Budget-alert emails are queued whenever `POST /api/budgets/check-alerts` fires a new
  alert. A weekly digest is queued every Monday (UTC) for each workspace owner/admin,
  deduped per ISO week. Test emails can be sent from the UI.
- All mail goes through `EmailOutbox`. With `SMTP_HOST` set it is delivered via SMTP
  (nodemailer); otherwise the `console` transport renders the message to the server log
  and marks it sent. Queued messages can be processed or retried from the UI (admin+).
- The in-process scheduler (`SCHEDULER_INTERVAL_MS`, default 15 minutes; disable with
  `SCHEDULER_ENABLED=false`) runs alerts → digest on Mondays → auto-sync for live
  connections with auto-sync enabled → outbox delivery. It runs only while the server
  process is awake.

### Activity log (`/app/activity`)
- Append-only audit trail of sign-ins, campaign/lead/audience/budget edits, applied
  budget shifts, integration connections/tests/syncs, CSV imports, outbox emails and
  team/settings changes, with actor, role, time, IP and a plain-language summary.
  Filter by action group, record type or free text. Scoped to the workspace; never
  stores credentials, passwords or tokens.

### Not included in this release
- **Two-factor authentication** and **refresh-token rotation** are not implemented.
  Settings → Security states this explicitly instead of showing non-functional switches.
  Sessions are single 7-day JWTs (httpOnly cookie plus bearer token for embedded previews).
- OAuth consent flows for Google/Meta are not included; live connections take access
  tokens (Google can exchange a refresh token for access tokens on each sync).

## License

MIT — suitable for portfolio and educational use.
