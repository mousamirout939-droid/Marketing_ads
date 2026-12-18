import { expect, test } from '@playwright/test';

/**
 * Orbit end-to-end smoke suite.
 * Runs against the seeded demo workspace (demo@orbit.io / Demo1234!).
 * Every test signs in through the real login form; no API shortcuts.
 */

const TOUR = '[data-testid="onboarding-tour"]';
const TOAST = '[role="status"]';
const DEMO = { email: 'demo@orbit.io', password: 'Demo1234!' };

test.describe.configure({ mode: 'serial' });

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    // The pre-login session probe (/api/auth/me) is expected to answer 401.
    if (message.type() === 'error' && !/status of 401/.test(message.text())) errors.push(`console: ${message.text()}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && !/\/api\/auth\/me$/.test(new URL(response.url()).pathname)) {
      errors.push(`http ${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });
  return errors;
}

async function signIn(page) {
  await page.goto('/login');
  await page.locator('form input[type=email]').first().fill(DEMO.email);
  await page.locator('form input[type=password]').first().fill(DEMO.password);
  await page.click('button[type=submit]');
  await expect(page).toHaveURL(/\/app\/dashboard$/, { timeout: 20_000 });
}

/** Fresh browser profile → the first-visit tour opens on the dashboard; skip it. */
async function dismissTour(page) {
  const skip = page.locator('[data-testid="tour-skip"]');
  await skip.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {});
  if (await skip.count()) {
    await skip.click();
    await expect(page.locator(TOUR)).toHaveCount(0);
  }
}

async function signInAndDismissTour(page) {
  await signIn(page);
  await dismissTour(page);
}

test('signs in, walks the first-visit tour once, and renders every module', async ({ page }) => {
  const errors = watchErrors(page);
  await signIn(page);

  // Tour opens automatically on the first dashboard visit.
  await expect(page.locator(TOUR)).toBeVisible({ timeout: 8_000 });
  await expect(page.locator(TOUR)).toContainText('Welcome to Orbit');
  await page.locator('[data-testid="tour-next"]').click();
  await expect(page.locator(TOUR)).toContainText('Forecast and test budget moves');
  await page.locator('[data-testid="tour-skip"]').click();
  await expect(page.locator(TOUR)).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('orbit-tour-done'))).toBe('1');

  // Reloading does not re-open the tour.
  await page.reload();
  await expect(page.locator('h1').first()).toContainText('Campaign control room');
  await page.waitForTimeout(1_100);
  await expect(page.locator(TOUR)).toHaveCount(0);

  const routes = [
    ['planner', 'Planner & forecast'],
    ['analytics', 'Analytics'],
    ['insights', 'Smart insights'],
    ['campaigns', 'Campaigns'],
    ['channels', 'Marketing channels'],
    ['audiences', 'Audiences'],
    ['budgets', 'Budget management'],
    ['leads', 'Lead management'],
    ['integrations', 'Integrations & data'],
    ['activity', 'Activity log'],
    ['reports', 'Reports'],
    ['team', 'Team management'],
    ['settings', 'Settings'],
  ];
  for (const [path, heading] of routes) {
    await page.goto(`/app/${path}`);
    await expect(page.locator('h1').first()).toContainText(heading);
    await expect(page.locator('[data-testid="route-loader"]')).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `/app/${path} should not scroll horizontally on desktop`).toBeLessThanOrEqual(1);
  }

  expect(errors).toEqual([]);
});

test('planner forecasts revenue and applies a simulated budget shift', async ({ page }) => {
  const errors = watchErrors(page);
  await signInAndDismissTour(page);
  await page.goto('/app/planner');

  await expect(page.getByRole('heading', { name: 'Planner & forecast' })).toBeVisible();
  await expect(page.getByText('Projected revenue').first()).toBeVisible();
  await expect(page.getByText('80% range').first()).toBeVisible();
  await expect(page.getByText('Revenue before → after')).toBeVisible({ timeout: 15_000 });

  // Shift $100 of campaign budget from Google to Email and wait for the model to price it.
  if ((await page.getByLabel('Shift 1 source channel').count()) === 0) await page.getByRole('button', { name: 'Add shift' }).click();
  await page.getByLabel('Shift 1 source channel').selectOption('google');
  await page.getByLabel('Shift 1 destination channel').selectOption('email');
  await page.getByLabel('Shift 1 amount').fill('100');
  const applyButton = page.getByRole('button', { name: 'Apply to budgets' });
  await expect(applyButton).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('main')).toContainText('Projected 30-day revenue');

  const simulated = page.waitForResponse((r) => r.url().includes('/api/forecast/simulate') && r.request().method() === 'POST');
  await page.getByLabel('Shift 1 amount').fill('150');
  expect((await simulated).ok()).toBe(true);
  await expect(applyButton).toBeEnabled({ timeout: 15_000 });

  await applyButton.click();
  const dialog = page.getByRole('dialog', { name: 'Apply budget shifts?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Google');
  await expect(dialog).toContainText('Email');
  const applied = page.waitForResponse((r) => r.url().includes('/api/forecast/apply') && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Apply shifts' }).click();
  const response = await applied;
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  expect(body.movedTotal).toBe(150);
  expect(body.changes.length).toBeGreaterThanOrEqual(1);

  await expect(dialog).toHaveCount(0);
  await expect(page.locator(TOAST).filter({ hasText: /Applied: \$150 moved/ }).first()).toBeVisible();
  await expect(page.getByText('No shifts queued')).toBeVisible();
  expect(errors).toEqual([]);
});

test('integrations: connect sandbox, test, sync and import a CSV row', async ({ page }) => {
  const errors = watchErrors(page);
  await signInAndDismissTour(page);
  await page.goto('/app/integrations');
  await expect(page.getByRole('heading', { name: 'Where your metrics come from' })).toBeVisible();

  // Connect (or re-save) Google Ads in sandbox mode — no credentials, no external API call.
  await page.locator('[data-testid="connect-google_ads"]').click();
  await expect(page.locator('#connect-form')).toBeVisible();
  await expect(page.locator('#connect-form')).toContainText('No credentials needed');
  await page.locator('#connect-form input[placeholder="123-456-7890"]').fill('123-456-7890');
  const connect = page.waitForResponse((r) => r.url().includes('/api/integrations/google_ads/connect'));
  await page.locator('button[form="connect-form"]').click();
  expect((await connect).status()).toBe(200);
  await expect(page.locator('#connect-form')).toHaveCount(0);

  const card = page.locator('[data-testid="provider-google_ads"]');
  await expect(card).toContainText('Sandbox');
  await expect(card).toContainText('Connected');

  // Test connection.
  await page.locator('[data-testid="test-google_ads"]').click();
  await expect(page.locator(TOAST).filter({ hasText: /Sandbox mode is ready/ }).first()).toBeVisible();

  // Sync the last 7 days.
  await page.locator('[data-testid="sync-google_ads"]').click();
  await expect(page.locator('#sync-form')).toBeVisible();
  const sync = page.waitForResponse((r) => r.url().includes('/api/integrations/google_ads/sync'));
  await page.locator('button[form="sync-form"]').click();
  const syncBody = await (await sync).json();
  expect(syncBody.ok).toBe(true);
  expect(syncBody.mode).toBe('sandbox');
  expect(syncBody.records).toBeGreaterThan(0);
  await expect(page.locator('#sync-form')).toHaveCount(0);

  const notice = page.locator('[data-testid="integration-notice"]');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('Google Ads sandbox sync finished');
  await expect(notice).toContainText('synthetic rows');
  await expect(notice).toContainText('not data from Google Ads');

  // Import a CSV row for a brand-new campaign so the run is repeatable.
  const stamp = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const csv = [
    'campaign,channel,date,impressions,clicks,leads,conversions,spend,revenue',
    `E2E Retention ${stamp},email,${today},0,120,9,6,60.00,410.00`,
    `E2E Retention ${stamp},email,${today},not-a-date,0,0,0,0,0`,
  ].join('\n');
  await page.locator('[data-testid="csv-text"]').fill(csv);
  const imported = page.waitForResponse((r) => r.url().includes('/api/integrations/import/csv'));
  await page.locator('[data-testid="csv-import"]').click();
  const csvBody = await (await imported).json();
  expect(csvBody.imported).toBe(1);
  expect(csvBody.createdCampaigns).toBe(1);
  expect(csvBody.errorCount).toBe(1);
  const result = page.locator('[data-testid="csv-result"]');
  await expect(result).toContainText('Import finished');
  await expect(result).toContainText('not a valid non-negative number');
  await expect(page.locator('main')).toContainText('Recent sync activity');
  await expect(page.locator('main')).toContainText('CSV upload');
  expect(errors).toEqual([]);
});

test('email outbox: test email, weekly digest and queue processing', async ({ page }) => {
  const errors = watchErrors(page);
  await signInAndDismissTour(page);
  await page.goto('/app/integrations');
  const outbox = page.locator('[data-testid="outbox-panel"]');
  await outbox.scrollIntoViewIfNeeded();
  await expect(outbox).toContainText('Email outbox & scheduler');
  await expect(outbox).toContainText(/Every \d+ min|Background scheduler off/);

  // Test email → lands in the outbox list as sent (console transport when SMTP is not configured).
  const testResponse = page.waitForResponse((r) => r.url().includes('/api/outbox/test'));
  await page.locator('[data-testid="outbox-test"]').click();
  const testBody = await (await testResponse).json();
  expect(testBody.ok).toBe(true);
  expect(testBody.email.status).toBe('sent');
  await expect(page.locator(TOAST).filter({ hasText: /test email/i }).first()).toBeVisible();
  await expect(outbox).toContainText('Orbit test email');

  // Weekly digest → either freshly queued or already queued this ISO week for every admin.
  const digestResponse = page.waitForResponse((r) => r.url().includes('/api/outbox/digest'));
  await page.locator('[data-testid="outbox-digest"]').click();
  const digestBody = await (await digestResponse).json();
  expect(digestBody.ok).toBe(true);
  expect(digestBody.queued + digestBody.deduped).toBeGreaterThanOrEqual(1);

  // Filter to weekly digests: this week's digest is listed even when it was queued on an earlier visit.
  const digestFiltered = page.waitForResponse((r) => r.url().includes('/api/outbox?') && r.url().includes('type=weekly_digest'));
  await page.getByLabel('Filter outbox by type').selectOption('weekly_digest');
  const digestList = await (await digestFiltered).json();
  expect(digestList.items.length).toBeGreaterThanOrEqual(1);
  expect(digestList.items.every((item) => item.type === 'weekly_digest')).toBe(true);
  await expect(outbox).toContainText('Orbit weekly digest');
  await expect(outbox).not.toContainText('Orbit test email');

  // Clear the type filter again before draining the queue.
  const allTypes = page.waitForResponse((r) => r.url().includes('/api/outbox?') && !r.url().includes('type=weekly_digest'));
  await page.getByLabel('Filter outbox by type').selectOption('');
  await allTypes;

  // Process queue → drains anything left queued.
  const processResponse = page.waitForResponse((r) => r.url().includes('/api/outbox/process'));
  await page.locator('[data-testid="outbox-process"]').click();
  const processBody = await (await processResponse).json();
  expect(processBody.success).toBe(true);
  expect(processBody.failed).toBe(0);

  // Filter to sent mail: the list refreshes from the API with only sent rows.
  const filtered = page.waitForResponse((r) => r.url().includes('/api/outbox?') && r.url().includes('status=sent'));
  await page.getByLabel('Filter outbox by status').selectOption('sent');
  const filteredBody = await (await filtered).json();
  expect(filteredBody.items.length).toBeGreaterThan(0);
  expect(filteredBody.items.every((item) => item.status === 'sent')).toBe(true);
  await expect(outbox).toContainText('To demo@orbit.io');
  expect(errors).toEqual([]);
});

test('activity log records the flow with working filters', async ({ page }) => {
  const errors = watchErrors(page);
  await signInAndDismissTour(page);
  await page.goto('/app/activity');
  const list = page.locator('[data-testid="activity-list"]');
  await expect(list).toBeVisible();
  await expect(list).toContainText('Budget reallocated');
  await expect(list).toContainText('Sync completed');
  await expect(list).toContainText('CSV imported');

  // Filter by action group "integration".
  await page.locator('[data-testid="activity-action"]').selectOption('integration');
  await expect(list).not.toContainText('Budget reallocated');
  await expect(list).toContainText(/Sync completed|Connection tested|Integration connected/);
  const rows = await list.locator('li').allInnerTexts();
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((row) => /integration\.(connected|synced|tested|disconnected)/.test(row))).toBe(true);

  // Free-text search for CSV import events.
  await page.locator('[data-testid="activity-action"]').selectOption('');
  await page.locator('[data-testid="activity-search"]').fill('CSV');
  await expect(list).toContainText('CSV imported');
  await expect(list).not.toContainText('Budget reallocated');

  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(list).toContainText('Budget reallocated');
  expect(errors).toEqual([]);
});

test('tour can be replayed from the account menu and Settings, and closed with Escape', async ({ page }) => {
  await signInAndDismissTour(page);
  await page.locator('[data-testid="account-menu"]').click();
  await page.locator('[data-testid="menu-tour"]').click();
  await expect(page.locator(TOUR)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator(TOUR)).toHaveCount(0);

  await page.goto('/app/settings');
  await page.getByRole('button', { name: 'Appearance' }).click();
  await page.locator('[data-testid="replay-tour"]').click();
  await expect(page.locator(TOUR)).toBeVisible();
  for (let i = 0; i < 5; i += 1) await page.locator('[data-testid="tour-next"]').click();
  await expect(page.locator(TOUR)).toContainText('Roles, reports and settings');
  await page.locator('[data-testid="tour-finish"]').click();
  await expect(page.locator(TOUR)).toHaveCount(0);
});
