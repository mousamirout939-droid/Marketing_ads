# Orbit API reference

Base URL: `/api` · JSON unless noted · Auth: httpOnly cookie `orbit_token` (also accepts `Authorization: Bearer <jwt>`).

Error shape:

```json
{ "success": false, "message": "Please check the highlighted fields",
  "details": [{ "field": "email", "message": "Enter a valid email" }] }
```

Status codes: `400` bad request, `401` unauthenticated, `403` role denied,
`404` not found / not in your workspace, `409` duplicate, `422` validation, `429` rate limited.

---

## Auth

| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | `name, email, password, company?` | Creates an owner workspace; seeds sample data when `SEED_ON_REGISTER=true` |
| POST | `/auth/login` | `email, password` | Sets the auth cookie, returns `user` + `token` |
| POST | `/auth/logout` | — | Clears the cookie |
| GET | `/auth/me` | — | Current user (protected) |
| POST | `/auth/forgot-password` | `email` | Always 200. In demo mode returns `resetToken` |
| POST | `/auth/reset-password/:token` | `password` | Consumes a 30-minute token |
| PATCH | `/auth/password` | `currentPassword, newPassword` | Authenticated change |

## Campaigns

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/campaigns` | `page, limit, search, status, channel, audience, assignedTo, from, to, sort` (`newest, oldest, name, budget, ending`) |
| GET | `/campaigns/compare?ids=a,b` | 2–4 campaigns |
| GET | `/campaigns/:id` | Includes daily metrics and budget |
| POST | `/campaigns` | manager+; creates a matching budget |
| PUT | `/campaigns/:id` | manager+; partial update |
| PATCH | `/campaigns/:id/status` | `{ status: draft\|active\|paused\|completed }` |
| DELETE | `/campaigns/:id` | admin+; cascades metrics + budget, unlinks leads |

Campaign payload: `name, channel, status, objective, description, startDate, endDate,
totalBudget, dailyBudget, audience?, assignedTo?, tags[], landingUrl?, notes?`.

List response adds `performance` (derived metrics), `budgetUtilization`, `daysRemaining`
and a `summary` of status counts.

## Dashboard, analytics, channels, insights

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/dashboard?range=7d\|30d\|90d\|today\|custom&startDate&endDate` | KPIs, deltas vs previous period, series, channels, funnel, top campaigns, recent leads, budget |
| GET | `/analytics?range=&channel=` | Totals, per-day ratios, channel breakdown, per-campaign ratio table |
| GET | `/channels?range=` | Six channels with spend/leads/ROI and integration status |
| GET | `/insights?range=` | Health score, severity summary, ranked recommendations |

All ratios: `ctr, cpc, cpm, cpa, cpl, conversionRate, leadRate, roas, roi, profit`.

## Budgets

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/budgets` | Hydrated with spend, utilisation, pace, projections, status |
| POST | `/budgets` | manager+; `campaign, amount, periodStart, periodEnd, alertThreshold, notes` |
| PUT | `/budgets/:id` | manager+ |
| DELETE | `/budgets/:id` | admin+ |
| POST | `/budgets/check-alerts` | Creates threshold/exhaustion notifications (deduplicated) |
| GET | `/budgets/chart` | Monthly spend vs revenue |

## Leads

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/leads` | `page, limit, search, status, source, campaign, assignedTo`; includes pipeline summary |
| GET | `/leads/:id` | |
| POST | `/leads` | manager+; notifies the workspace |
| PUT | `/leads/:id` | manager+ |
| PATCH | `/leads/:id/status` | `{ status }` |
| PATCH | `/leads/:id/assign` | `{ assignedTo: ObjectId \| null }` |
| POST | `/leads/:id/convert` | `{ value? }` → status `won`, sets `wonAt` |
| DELETE | `/leads/:id` | admin+ |

Stages: `new, contacted, qualified, proposal, negotiation, won, lost`.

## Audiences

`GET /audiences` (search, status, pagination) · `POST` (manager+) · `PUT /:id` · `DELETE /:id` (admin+, detaches campaigns).

Payload: `name, description, demographics { ageMin, ageMax, gender, locations[], interests[], devices[], income }, estimatedSize, status`.

## Team

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/team` | Members, owner, campaigns, permissions note |
| POST | `/team` | admin+; returns generated `temporaryPassword` once |
| PUT | `/team/:id` | admin+; `role, title, status` (admin changes need owner) |
| PUT | `/team/:id/assignments` | admin+; `{ campaignIds: [] }` |
| DELETE | `/team/:id` | admin+; deactivates the user |

## Notifications

`GET /notifications?type=&unread=true&page=&limit=` (returns `unread`, `unreadByType`) ·
`PATCH /notifications/:id/read` · `PATCH /notifications/read-all` · `DELETE /notifications/:id`.

Types: `budget_alert, campaign, lead, team, system`. Severities: `info, success, warning, critical`.

## Settings

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/settings` | Profile, workspace counts, integrations, security metadata |
| PUT | `/settings/profile` | `name, title, phone, timezone, avatarColor` |
| PUT | `/settings/company` | admin+; `{ company }` |
| PUT | `/settings/preferences` | `{ theme?, emailAlerts? }` |

## Reports

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/reports/summary?range=` | Health summary + available formats |
| GET | `/reports/export?format=pdf\|xlsx\|csv&range=&channel=` | Binary download with `Content-Disposition` |

## Health

`GET /health` → `{ success, status: "ok", service: "orbit-api", environment, time }`.


---

## Forecast & budget simulator

All routes require `Authorization: Bearer <token>` (or the session cookie) and are scoped to the caller's workspace.

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| GET | `/api/forecast?lookback=30&horizon=30` | any member | OLS trend forecast. `lookback` 7–90 complete days ending yesterday, `horizon` 7–90 days. Returns `period`, `actual`, `projected` (with `revenueLow`/`revenueHigh`, `spendLow`/`spendHigh`), `delta`, `trends`, `method`, `caveat`, `hasData` and `daily[]` (`kind: 'actual' | 'forecast'`). |
| POST | `/api/forecast/simulate` | any member | Body `{ lookback?, shifts: [{ from, to, amount }] }` (1–5 shifts, different channels). Pure calculation, nothing saved. Returns `baseline`, `projected`, `delta`, `applied[]` (effective amounts after capping), `channels[]` (before/after budget, revenue, ROI), `issues[]`, `notes[]`, `elasticity: 0.85`. |
| POST | `/api/forecast/apply` | manager+ | Same body. Redistributes each affected channel's new total across its campaigns proportionally and syncs linked budgets. Returns `changes[]`, `movedTotal`, `skipped[]`, `issues[]`. `400` when no budget can be moved; `403` for viewers. Logs `budget.shift_applied` and creates a system notification. |

## Integrations & data import

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| GET | `/api/integrations` | any member | `providers[]` (metadata, connection state, `mode`, `accountId`, `accountName`, `credentialSummary` hints, `autoSync`, `lastSyncAt`, `lastSyncStatus`, `lastError`, latest `logs`), recent `logs[]`, `sources` (metric rows per source: `demo`, `manual`, `google_ads`, `meta_ads`), `liveMetrics`, `sandboxAllowed`, `csvColumns`, `csvTemplate`. Never returns credentials. |
| POST | `/api/integrations/:provider/connect` | admin+ | `provider` is `google_ads` or `meta_ads`. Body `{ mode: 'sandbox' | 'live', accountId, accountName?, credentials?, autoSync? }`. Live mode validates required credentials and encrypts them (AES-256-GCM). |
| POST | `/api/integrations/:provider/test` | admin+ | Sandbox: returns ready message without any external call. Live: calls the provider's lightweight verification endpoint. `{ ok, message, mode }`. |
| POST | `/api/integrations/:provider/sync` | manager+ | Body `{ since?, until? }` (`YYYY-MM-DD`, window ≤ 92 days, defaults to last 7 days). Returns `{ ok, message, mode, records, createdCampaigns, matchedCampaigns, skipped, dateFrom, dateTo, log }`. Sandbox rows use `source: 'demo'`; live rows use the provider name. |
| DELETE | `/api/integrations/:provider` | admin+ | Removes the connection and its encrypted credentials; previously synced metrics are kept. |
| GET | `/api/integrations/logs?page=&limit=&provider=` | any member | Paginated sync/import history (`SyncLog`). |
| POST | `/api/integrations/import/csv` | manager+ | Body `{ csv, createMissing? }`. Required columns `campaign, channel, date`; optional `impressions, clicks, leads, conversions, spend, revenue`. Up to 5,000 rows. Returns `{ ok, imported, skipped, createdCampaigns, matchedCampaigns, dateFrom, dateTo, errors[], errorCount, message }`. Rows are stored as `source: 'manual'`; re-importing the same campaign/date updates the row. |

## Email outbox & scheduler

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| GET | `/api/outbox?page=&limit=&status=&type=` | any member | Paginated emails (`status`: `queued | sent | failed`; `type`: `budget_alert | weekly_digest | test`), `summary` counts and `schedule` (`enabled`, `intervalMinutes`, `nextDigestAt`, `digestDay`, `transport: 'smtp' | 'console'`). Bodies are included for preview. |
| POST | `/api/outbox/test` | admin+ | Queues and immediately processes a test email to the caller. |
| POST | `/api/outbox/digest` | admin+ | Queues and processes this ISO week's digest for all workspace owners/admins. Already-queued recipients are reported in `deduped`. |
| POST | `/api/outbox/process` | admin+ | Delivers queued emails (`{ processed, sent, failed, items }`). |
| POST | `/api/outbox/:id/retry` | admin+ | Re-queues and delivers a failed or queued email. `404` for other workspaces. |

Budget-alert emails are queued automatically when `POST /api/budgets/check-alerts` creates a notification, deduped per notification and recipient.

## Activity log

| Method | Path | Role | Description |
| --- | --- | --- | --- |
| GET | `/api/activity?page=&limit=&search=&action=&entityType=` | any member | Newest-first audit trail for the workspace. `action` matches an action prefix (e.g. `integration` matches `integration.synced`); `search` matches summary, actor name or action. Returns `items[]` (`id`, `action`, `entityType`, `entityId`, `summary`, `meta`, `actorName`, `actorEmail`, `actorRole`, `ip`, `createdAt`), `total`, `page`, `pages` and `filters: { actions, entityTypes }`. |

## Environment switches for these modules

See `.env.example` for the full list: `INTEGRATION_ENCRYPTION_KEY`, `ALLOW_CONNECTOR_SANDBOX`, `APP_URL`, `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE`/`SMTP_USER`/`SMTP_PASS`/`SMTP_FROM`, `SCHEDULER_ENABLED`, `SCHEDULER_INTERVAL_MS`, `LOG_FORMAT`, `LOG_LEVEL`.
