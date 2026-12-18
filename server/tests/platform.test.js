import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Campaign } from '../src/models/Campaign.js';
import { CampaignMetric } from '../src/models/CampaignMetric.js';
import { Budget } from '../src/models/Budget.js';
import { Integration } from '../src/models/Integration.js';
import { ActivityLog } from '../src/models/ActivityLog.js';
import { EmailOutbox } from '../src/models/EmailOutbox.js';
import { SyncLog } from '../src/models/SyncLog.js';
import { decryptJson, encryptJson, maskSecret } from '../src/utils/crypto.js';
import { runScheduledJobs } from '../src/services/schedulerService.js';
import { addDays, dayKey, startOfUTCDay } from '../src/utils/dates.js';

const app = createApp();
const API = '/api';
// Separate database from api.test.js so the two test files can run in parallel.
const mongoUri = process.env.MONGODB_URI_PLATFORM || 'mongodb://127.0.0.1:27017/orbit_marketing_platform_test';

let owner;
let ownerToken;
let other;
let otherToken;
let viewerToken;
let googleCampaign;
let facebookCampaign;
let instagramCampaign;
const today = startOfUTCDay(new Date());
const DAY = 86400000;

const auth = (token) => ({ Authorization: `Bearer ${token}` });

async function register(payload) {
  const res = await request(app).post(`${API}/auth/register`).send(payload);
  expect(res.status).toBe(201);
  return res.body;
}

async function seedCampaign(spec) {
  const res = await request(app)
    .post(`${API}/campaigns`)
    .set(auth(ownerToken))
    .send({
      status: 'active',
      objective: 'leads',
      startDate: addDays(today, -15).toISOString(),
      endDate: addDays(today, 15).toISOString(),
      ...spec,
    });
  expect(res.status).toBe(201);
  return res.body.campaign;
}

beforeAll(async () => {
  await connectDB(mongoUri);
  await mongoose.connection.dropDatabase();

  const first = await register({ name: 'Forecast Owner', email: 'forecast@test.orbit', password: 'Password123!', company: 'Forecast Co' });
  owner = first.user;
  ownerToken = first.token;
  const second = await register({ name: 'Other Owner', email: 'other@test.orbit', password: 'Password123!', company: 'Other Co' });
  other = second.user;
  otherToken = second.token;

  const viewer = await request(app)
    .post(`${API}/team`)
    .set(auth(ownerToken))
    .send({ name: 'Read Only', email: 'viewer@test.orbit', role: 'viewer' });
  expect(viewer.status).toBe(201);
  const login = await request(app).post(`${API}/auth/login`).send({ email: 'viewer@test.orbit', password: viewer.body.temporaryPassword });
  expect(login.status).toBe(200);
  viewerToken = login.body.token;

  googleCampaign = await seedCampaign({ name: 'Search A', channel: 'google', totalBudget: 3000 });
  facebookCampaign = await seedCampaign({ name: 'Social B', channel: 'facebook', totalBudget: 2000 });
  instagramCampaign = await seedCampaign({ name: 'IG C', channel: 'instagram', totalBudget: 1000 });

  // 15 days of flat history: offsets -14..0. Forecast looks at -14..-1, simulator at -13..0.
  const metrics = [];
  for (let offset = -14; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    metrics.push(
      { workspace: owner._id, campaign: googleCampaign._id, date, channel: 'google', impressions: 3000, clicks: 80, leads: 5, conversions: 4, spend: 100, revenue: 250, source: 'demo' },
      { workspace: owner._id, campaign: facebookCampaign._id, date, channel: 'facebook', impressions: 2000, clicks: 50, leads: 2, conversions: 1, spend: 100, revenue: 100, source: 'demo' },
      { workspace: owner._id, campaign: instagramCampaign._id, date, channel: 'instagram', impressions: 900, clicks: 20, leads: 0, conversions: 0, spend: 50, revenue: 50, source: 'demo' }
    );
  }
  await CampaignMetric.insertMany(metrics);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

describe('crypto helpers', () => {
  it('round-trips credentials through AES-256-GCM and rejects tampering', () => {
    const secret = { developerToken: 'dev-token-1234', accessToken: 'ya29.secret-token-9876' };
    const payload = encryptJson(secret);
    expect(payload).toMatch(/^v1\./);
    expect(payload).not.toContain('dev-token-1234');
    expect(decryptJson(payload)).toEqual(secret);
    expect(() => decryptJson(`${payload.slice(0, -4)}AAAA`)).toThrow();
    expect(maskSecret('dev-token-1234')).toBe('••••1234');
    expect(maskSecret('abc')).toBe('••••');
  });
});

describe('forecasting', () => {
  it('projects a flat daily series into total revenue, spend and leads', async () => {
    const res = await request(app).get(`${API}/forecast?lookback=14&horizon=14`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    expect(res.body.hasData).toBe(true);
    expect(res.body.daily).toHaveLength(28);
    expect(res.body.daily.filter((d) => d.kind === 'forecast')).toHaveLength(14);
    expect(res.body.projected.revenue).toBeCloseTo(5600, 0); // 400/day × 14
    expect(res.body.projected.spend).toBeCloseTo(3500, 0); // 250/day × 14
    expect(res.body.projected.leads).toBeCloseTo(98, 0); // 7/day × 14
    expect(res.body.actual.revenue).toBeCloseTo(5600, 0);
    expect(res.body.trends.revenue.direction).toBe('flat');
    expect(res.body.period.forecastStart).toBe(dayKey(today));
  });

  it('rejects out-of-range horizons and keeps workspaces isolated', async () => {
    const bad = await request(app).get(`${API}/forecast?horizon=3`).set(auth(ownerToken));
    expect(bad.status).toBe(422);
    const otherRes = await request(app).get(`${API}/forecast`).set(auth(otherToken));
    expect(otherRes.status).toBe(200);
    expect(otherRes.body.hasData).toBe(false);
    expect(otherRes.body.projected.revenue).toBe(0);
    const anon = await request(app).get(`${API}/forecast`);
    expect(anon.status).toBe(401);
  });
});

describe('budget-shift simulator and apply', () => {
  it('prices a shift from a high-ROI channel to a low-ROI channel as a loss (elasticity 0.85)', async () => {
    const res = await request(app)
      .post(`${API}/forecast/simulate`)
      .set(auth(ownerToken))
      .send({ lookback: 14, shifts: [{ from: 'google', to: 'facebook', amount: 500 }] });
    expect(res.status).toBe(200);
    // 14-day baseline: google 1400 spend / 3500 revenue, facebook 1400 / 1400, instagram 700 / 700.
    expect(res.body.baseline.spend).toBeCloseTo(3500, 0);
    expect(res.body.baseline.revenue).toBeCloseTo(5600, 0);
    const google = res.body.channels.find((c) => c.channel === 'google');
    const facebook = res.body.channels.find((c) => c.channel === 'facebook');
    expect(google.budgetDelta).toBe(-500);
    expect(facebook.budgetDelta).toBe(500);
    expect(google.projectedSpend).toBeCloseTo(900, 0);
    expect(facebook.projectedSpend).toBeCloseTo(1900, 0);
    // Diminishing returns: revenue does not move one-for-one with spend.
    const googleExpected = 3500 * (900 / 1400) ** 0.85;
    const facebookExpected = 1400 * (1900 / 1400) ** 0.85;
    expect(google.projectedRevenue).toBeCloseTo(googleExpected, 0);
    expect(facebook.projectedRevenue).toBeCloseTo(facebookExpected, 0);
    expect(res.body.delta.revenue).toBeLessThan(0);
    expect(res.body.projected.spend).toBeCloseTo(res.body.baseline.spend, 0);
    expect(res.body.applied).toEqual([{ from: 'google', to: 'facebook', amount: 500 }]);
    expect(res.body.issues).toHaveLength(0);
    // Nothing was persisted by a simulation.
    const stored = await Campaign.findById(googleCampaign._id).lean();
    expect(stored.totalBudget).toBe(3000);
  });

  it('values a shift to the stronger channel as upside and caps over-shifts with a warning', async () => {
    const up = await request(app)
      .post(`${API}/forecast/simulate`)
      .set(auth(ownerToken))
      .send({ lookback: 14, shifts: [{ from: 'facebook', to: 'google', amount: 200 }] });
    expect(up.status).toBe(200);
    expect(up.body.delta.revenue).toBeGreaterThan(0);

    const over = await request(app)
      .post(`${API}/forecast/simulate`)
      .set(auth(ownerToken))
      .send({ lookback: 14, shifts: [{ from: 'instagram', to: 'google', amount: 5000 }] });
    expect(over.status).toBe(200);
    expect(over.body.applied[0].amount).toBe(1000); // capped at instagram's $1,000 budget
    expect(over.body.issues.some((i) => /only has \$1,000/.test(i.message))).toBe(true);
  });

  it('validates shift input', async () => {
    const same = await request(app).post(`${API}/forecast/simulate`).set(auth(ownerToken)).send({ shifts: [{ from: 'google', to: 'google', amount: 100 }] });
    expect(same.status).toBe(422);
    const zero = await request(app).post(`${API}/forecast/simulate`).set(auth(ownerToken)).send({ shifts: [{ from: 'google', to: 'facebook', amount: 0 }] });
    expect(zero.status).toBe(422);
    const badChannel = await request(app).post(`${API}/forecast/simulate`).set(auth(ownerToken)).send({ shifts: [{ from: 'tiktok', to: 'facebook', amount: 50 }] });
    expect(badChannel.status).toBe(422);
  });

  it('applies a shift to campaign budgets, syncs budgets and writes the audit trail', async () => {
    const res = await request(app)
      .post(`${API}/forecast/apply`)
      .set(auth(ownerToken))
      .send({ lookback: 14, shifts: [{ from: 'facebook', to: 'google', amount: 200 }] });
    expect(res.status).toBe(200);
    expect(res.body.changes).toHaveLength(2);
    expect(res.body.movedTotal).toBe(200);

    const google = await Campaign.findById(googleCampaign._id).lean();
    const facebook = await Campaign.findById(facebookCampaign._id).lean();
    expect(google.totalBudget).toBe(3200);
    expect(facebook.totalBudget).toBe(1800);
    const googleBudget = await Budget.findOne({ campaign: googleCampaign._id }).lean();
    const facebookBudget = await Budget.findOne({ campaign: facebookCampaign._id }).lean();
    expect(googleBudget.amount).toBe(3200);
    expect(facebookBudget.amount).toBe(1800);

    const log = await ActivityLog.findOne({ workspace: owner._id, action: 'budget.shift_applied' }).lean();
    expect(log).toBeTruthy();
    expect(log.summary).toContain('$200 from Facebook Ads to Google Ads');
    expect(log.actorEmail).toBe('forecast@test.orbit');

    const again = await request(app)
      .post(`${API}/forecast/apply`)
      .set(auth(otherToken))
      .send({ lookback: 14, shifts: [{ from: 'google', to: 'facebook', amount: 100 }] });
    expect(again.status).toBe(400); // nothing to move in the other workspace → no cross-workspace write
    const untouched = await Campaign.findById(googleCampaign._id).lean();
    expect(untouched.totalBudget).toBe(3200);
  });

  it('blocks viewers from applying budgets and rejects empty shifts', async () => {
    const viewer = await request(app)
      .post(`${API}/forecast/apply`)
      .set(auth(viewerToken))
      .send({ shifts: [{ from: 'google', to: 'facebook', amount: 100 }] });
    expect(viewer.status).toBe(403);
    const empty = await request(app).post(`${API}/forecast/apply`).set(auth(ownerToken)).send({ shifts: [] });
    expect(empty.status).toBe(400);
  });
});

describe('integrations: connectors, sandbox sync and CSV import', () => {
  const secrets = { developerToken: 'DEV-SECRET-7788', accessToken: 'ACCESS-SECRET-9900', clientId: 'client-abc', clientSecret: 'CLIENT-SECRET-1122', refreshToken: 'REFRESH-SECRET-3344' };

  it('lists empty provider slots with metadata and no credential fields', async () => {
    const res = await request(app).get(`${API}/integrations`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    expect(res.body.providers.map((p) => p.provider)).toEqual(['google_ads', 'meta_ads']);
    expect(res.body.providers.every((p) => p.connected === false)).toBe(true);
    expect(res.body.providers[0].credentialFields.length).toBeGreaterThan(2);
    expect(res.body.csvTemplate).toContain('campaign,channel,date');
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain('encryptedCredentials');
    expect(raw).not.toContain('DEV-SECRET');
  });

  it('requires live credentials and viewer/admin role rules', async () => {
    const missing = await request(app).post(`${API}/integrations/google_ads/connect`).set(auth(ownerToken)).send({ mode: 'live', accountId: '123-456-7890', credentials: {} });
    expect(missing.status).toBe(400);
    expect(missing.body.message).toMatch(/Missing live credentials/);

    const viewer = await request(app).post(`${API}/integrations/google_ads/connect`).set(auth(viewerToken)).send({ mode: 'sandbox', accountId: '123' });
    expect(viewer.status).toBe(403);
    const viewerList = await request(app).get(`${API}/integrations`).set(auth(viewerToken));
    expect(viewerList.status).toBe(200);
  });

  it('stores live credentials encrypted and never returns them', async () => {
    const connect = await request(app)
      .post(`${API}/integrations/google_ads/connect`)
      .set(auth(ownerToken))
      .send({ mode: 'live', accountId: '123-456-7890', accountName: 'Live Google', credentials: secrets });
    expect(connect.status).toBe(200);
    expect(connect.body.integration.mode).toBe('live');
    expect(connect.body.integration.credentialSummary.developerToken.hint).toBe('••••7788');
    expect(connect.body.integration.credentialSummary.accessToken.present).toBe(true);
    const connectRaw = JSON.stringify(connect.body);
    for (const value of Object.values(secrets)) expect(connectRaw).not.toContain(value);

    const doc = await Integration.findOne({ workspace: owner._id, provider: 'google_ads' }).select('+encryptedCredentials').lean();
    expect(doc.encryptedCredentials).toBeTruthy();
    expect(doc.encryptedCredentials).not.toContain('DEV-SECRET-7788');
    expect(decryptJson(doc.encryptedCredentials)).toEqual(secrets);

    const list = await request(app).get(`${API}/integrations`).set(auth(ownerToken));
    const listRaw = JSON.stringify(list.body);
    for (const value of Object.values(secrets)) expect(listRaw).not.toContain(value);

    const otherList = await request(app).get(`${API}/integrations`).set(auth(otherToken));
    expect(otherList.body.providers.every((p) => p.connected === false)).toBe(true);

    const outsiderSync = await request(app).post(`${API}/integrations/google_ads/sync`).set(auth(otherToken)).send({});
    expect(outsiderSync.status).toBe(400);
  });

  it('connects, tests and syncs google_ads in sandbox mode with rows labelled demo', async () => {
    const off = await request(app).delete(`${API}/integrations/google_ads`).set(auth(ownerToken));
    expect(off.status).toBe(200);

    const connect = await request(app)
      .post(`${API}/integrations/google_ads/connect`)
      .set(auth(ownerToken))
      .send({ mode: 'sandbox', accountId: '123-456-7890' });
    expect(connect.status).toBe(200);
    expect(connect.body.integration.mode).toBe('sandbox');
    expect(connect.body.integration.credentialSummary).toEqual({});

    const test = await request(app).post(`${API}/integrations/google_ads/test`).set(auth(ownerToken));
    expect(test.status).toBe(200);
    expect(test.body.ok).toBe(true);
    expect(test.body.message).toMatch(/Sandbox mode/);

    const since = dayKey(addDays(today, -3));
    const until = dayKey(today);
    const sync = await request(app).post(`${API}/integrations/google_ads/sync`).set(auth(ownerToken)).send({ since, until });
    expect(sync.status).toBe(200);
    expect(sync.body.ok).toBe(true);
    expect(sync.body.mode).toBe('sandbox');
    expect(sync.body.createdCampaigns).toBe(3);
    expect(sync.body.records).toBe(12); // 3 sandbox campaigns × 4 days
    expect(sync.body.message).toMatch(/not data from Google Ads/);

    const campaigns = await Campaign.find({ workspace: owner._id, 'external.provider': 'google_ads' }).lean();
    expect(campaigns).toHaveLength(3);
    expect(campaigns.every((c) => c.demo === true && c.external.externalId.startsWith('sandbox-google_ads-'))).toBe(true);
    expect(campaigns.some((c) => c.channel === 'youtube')).toBe(true);

    // Sandbox rows must never masquerade as live provider data.
    const synced = await CampaignMetric.find({ campaign: { $in: campaigns.map((c) => c._id) } }).lean();
    expect(synced).toHaveLength(12);
    expect(synced.every((m) => m.source === 'demo')).toBe(true);
    // Sandbox rows use whole counts (never fractional leads/conversions) like the seeded demo data.
    expect(synced.every((m) => Number.isInteger(m.leads) && Number.isInteger(m.conversions) && m.leads >= m.conversions)).toBe(true);
    expect(await CampaignMetric.countDocuments({ workspace: owner._id, source: 'google_ads' })).toBe(0);

    const again = await request(app).post(`${API}/integrations/google_ads/sync`).set(auth(ownerToken)).send({ since, until });
    expect(again.body.ok).toBe(true);
    expect(again.body.createdCampaigns).toBe(0);
    expect(again.body.matchedCampaigns).toBe(3);
    expect(await CampaignMetric.countDocuments({ workspace: owner._id, source: 'demo', campaign: { $in: campaigns.map((c) => c._id) } })).toBe(12);

    const logs = await request(app).get(`${API}/integrations/logs?provider=google_ads`).set(auth(ownerToken));
    expect(logs.status).toBe(200);
    expect(logs.body.total).toBe(2);
    expect(logs.body.items[0].mode).toBe('sandbox');
    expect(await SyncLog.countDocuments({ workspace: other._id })).toBe(0);

    const list = await request(app).get(`${API}/integrations`).set(auth(ownerToken));
    const google = list.body.providers.find((p) => p.provider === 'google_ads');
    expect(google.connected).toBe(true);
    expect(google.lastSyncStatus).toBe('success');
    expect(google.logs).toHaveLength(2);
  });

  it('connects and syncs meta_ads in sandbox mode', async () => {
    await request(app).post(`${API}/integrations/meta_ads/connect`).set(auth(ownerToken)).send({ mode: 'sandbox', accountId: 'act_987654321' });
    const sync = await request(app)
      .post(`${API}/integrations/meta_ads/sync`)
      .set(auth(ownerToken))
      .send({ since: dayKey(addDays(today, -2)), until: dayKey(today) });
    expect(sync.status).toBe(200);
    expect(sync.body.ok).toBe(true);
    expect(sync.body.createdCampaigns).toBe(3);
    expect(sync.body.records).toBe(9);
    const metaCampaigns = await Campaign.find({ workspace: owner._id, 'external.provider': 'meta_ads' }).lean();
    expect(metaCampaigns.map((c) => c.channel).sort()).toEqual(['facebook', 'facebook', 'instagram']);
  });

  it('rejects invalid sync windows', async () => {
    const backwards = await request(app)
      .post(`${API}/integrations/meta_ads/sync`)
      .set(auth(ownerToken))
      .send({ since: dayKey(today), until: dayKey(addDays(today, -3)) });
    expect(backwards.status).toBe(400);
    const tooLong = await request(app)
      .post(`${API}/integrations/meta_ads/sync`)
      .set(auth(ownerToken))
      .send({ since: dayKey(addDays(today, -120)), until: dayKey(today) });
    expect(tooLong.status).toBe(400);
  });

  it('imports CSV rows for existing and new campaigns, and reports bad rows', async () => {
    const csv = [
      'Campaign,Channel,Date,Impressions,Clicks,Leads,Conversions,Spend,Revenue',
      `Search A,google,${dayKey(today)},5000,120,9,6,$130.50,420.25`,
      `CSV Launch,email,${dayKey(addDays(today, -1))},1200,60,5,3,45,260`,
      `"CSV Launch",email,${dayKey(today)},900,40,3,2,30,180`,
      `Unknown No Channel,,${dayKey(today)},100,10,1,1,10,20`,
      `Search A,google,not-a-date,100,10,1,1,10,20`,
      `Search A,google,${dayKey(today)},100,-5,1,1,10,20`,
      `Search A,tiktok,${dayKey(today)},100,10,1,1,10,20`,
    ].join('\n');

    const res = await request(app).post(`${API}/integrations/import/csv`).set(auth(ownerToken)).send({ csv });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.imported).toBe(3);
    expect(res.body.createdCampaigns).toBe(1);
    expect(res.body.matchedCampaigns).toBe(1);
    expect(res.body.errorCount).toBe(4);
    const messages = res.body.errors.map((e) => `${e.row}:${e.message}`).join(' | ');
    expect(messages).toMatch(/no valid channel/);
    expect(messages).toMatch(/not valid/);
    expect(messages).toMatch(/not a valid non-negative number/);
    expect(messages).toMatch(/Channel “tiktok”/);

    const launch = await Campaign.findOne({ workspace: owner._id, name: 'CSV Launch' }).lean();
    expect(launch).toBeTruthy();
    expect(launch.channel).toBe('email');
    expect(launch.demo).toBe(false);
    const manual = await CampaignMetric.find({ campaign: { $in: [googleCampaign._id, launch._id] }, source: 'manual' }).lean();
    expect(manual).toHaveLength(3);
    const searchRow = manual.find((m) => String(m.campaign) === String(googleCampaign._id));
    expect(searchRow.spend).toBe(130.5);
    expect(searchRow.revenue).toBe(420.25);

    // A second identical import updates the same rows instead of duplicating them.
    const twice = await request(app).post(`${API}/integrations/import/csv`).set(auth(ownerToken)).send({ csv });
    expect(twice.body.imported).toBe(3);
    expect(twice.body.createdCampaigns).toBe(0);
    expect(await CampaignMetric.countDocuments({ campaign: launch._id })).toBe(2);
  });

  it('validates CSV shape and blocks viewers from importing', async () => {
    const noDate = await request(app).post(`${API}/integrations/import/csv`).set(auth(ownerToken)).send({ csv: 'campaign,spend\nSearch A,10' });
    expect(noDate.status).toBe(400);
    const unparseable = await request(app).post(`${API}/integrations/import/csv`).set(auth(ownerToken)).send({ csv: 'campaign,date,spend\nSearch A,bad-date,10' });
    expect(unparseable.status).toBe(400);
    const viewer = await request(app)
      .post(`${API}/integrations/import/csv`)
      .set(auth(viewerToken))
      .send({ csv: `campaign,date,spend\nSearch A,${dayKey(today)},10` });
    expect(viewer.status).toBe(403);
  });
});

describe('email outbox, budget-alert emails and scheduler', () => {
  it('queues an email when a budget alert fires and delivers it through the outbox', async () => {
    const budget = await Budget.findOne({ workspace: owner._id, campaign: instagramCampaign._id });
    const update = await request(app).put(`${API}/budgets/${budget._id}`).set(auth(ownerToken)).send({ amount: 800 });
    expect(update.status).toBe(200);

    const check = await request(app).post(`${API}/budgets/check-alerts`).set(auth(ownerToken));
    expect(check.status).toBe(200);
    expect(check.body.created).toBeGreaterThanOrEqual(1);

    const queued = await request(app).get(`${API}/outbox?type=budget_alert&status=queued`).set(auth(ownerToken));
    expect(queued.status).toBe(200);
    // Facebook (83% after the applied shift) and Instagram (94% after lowering its budget) both alert.
    expect(queued.body.items.length).toBe(2);
    expect(queued.body.items.every((item) => item.to === 'forecast@test.orbit')).toBe(true);
    expect(queued.body.items.some((item) => /IG C|Social B/.test(item.subject))).toBe(true);
    expect(queued.body.items[0].subject).toMatch(/Budget alert/);
    expect(queued.body.schedule.transport).toBe('console');

    const process = await request(app).post(`${API}/outbox/process`).set(auth(ownerToken));
    expect(process.status).toBe(200);
    expect(process.body.sent).toBe(2);
    const delivered = await EmailOutbox.findOne({ workspace: owner._id, type: 'budget_alert', subject: /IG C/ }).lean();
    expect(delivered.status).toBe('sent');
    expect(delivered.transport).toBe('console');
    expect(delivered.sentAt).toBeTruthy();

    // Running alerts again must not create a second notification or email.
    await request(app).post(`${API}/budgets/check-alerts`).set(auth(ownerToken));
    expect(await EmailOutbox.countDocuments({ workspace: owner._id, type: 'budget_alert' })).toBe(2);
  });

  it('sends a test email and queues the weekly digest once per week (deduped)', async () => {
    const test = await request(app).post(`${API}/outbox/test`).set(auth(ownerToken));
    expect(test.status).toBe(200);
    expect(test.body.ok).toBe(true);
    expect(test.body.email.status).toBe('sent');
    expect(test.body.email.type).toBe('test');

    const digest = await request(app).post(`${API}/outbox/digest`).set(auth(ownerToken));
    expect(digest.status).toBe(200);
    expect(digest.body.queued).toBe(1);
    expect(digest.body.sent).toBe(1);
    const mail = await EmailOutbox.findOne({ workspace: owner._id, type: 'weekly_digest' }).lean();
    expect(mail.subject).toMatch(/Orbit weekly digest/);
    expect(mail.text).toMatch(/Revenue:/);
    expect(mail.text).toMatch(/Search A|Best channel/);

    const duplicate = await request(app).post(`${API}/outbox/digest`).set(auth(ownerToken));
    expect(duplicate.body.queued).toBe(0);
    expect(duplicate.body.deduped).toBe(1);
    expect(await EmailOutbox.countDocuments({ workspace: owner._id, type: 'weekly_digest' })).toBe(1);
  });

  it('restricts outbox actions to admins and isolates workspaces', async () => {
    for (const path of ['/outbox/test', '/outbox/digest', '/outbox/process']) {
      const res = await request(app).post(`${API}${path}`).set(auth(viewerToken));
      expect(res.status).toBe(403);
    }
    const viewerList = await request(app).get(`${API}/outbox`).set(auth(viewerToken));
    expect(viewerList.status).toBe(200);
    const otherList = await request(app).get(`${API}/outbox`).set(auth(otherToken));
    expect(otherList.body.items).toHaveLength(0);
    const otherRetry = await request(app).post(`${API}/outbox/000000000000000000000000/retry`).set(auth(otherToken));
    expect(otherRetry.status).toBe(404);
  });

  it('runs the scheduler pass: digest on Mondays, alerts and delivery for every workspace', async () => {
    // Make every existing queued message fail? No — just process and check a Monday in a fresh ISO week.
    const monday = new Date('2026-12-21T08:00:00.000Z');
    const summary = await runScheduledJobs({ now: monday });
    expect(summary.workspaces).toBeGreaterThanOrEqual(2);
    expect(summary.digestsQueued).toBeGreaterThanOrEqual(2); // one per workspace owner
    expect(summary.sent).toBeGreaterThanOrEqual(2);
    expect(summary.errors).toHaveLength(0);
    const otherDigest = await EmailOutbox.findOne({ workspace: other._id, type: 'weekly_digest' }).lean();
    expect(otherDigest.status).toBe('sent');
    expect(otherDigest.dedupeKey).toContain('2026-W52');

    // A non-Monday pass does not queue new digests.
    const tuesday = new Date('2026-12-22T08:00:00.000Z');
    const secondPass = await runScheduledJobs({ now: tuesday });
    expect(secondPass.digestsQueued).toBe(0);
  });
});

describe('activity log', () => {
  it('records key actions in order with actors, filters and pagination', async () => {
    const res = await request(app).get(`${API}/activity?limit=100`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    const actions = res.body.items.map((i) => i.action);
    for (const expected of [
      'auth.registered',
      'campaign.created',
      'budget.shift_applied',
      'integration.connected',
      'integration.synced',
      'data.imported',
      'email.test_sent',
      'digest.queued',
    ]) {
      expect(actions).toContain(expected);
    }
    expect(res.body.total).toBeGreaterThan(15);
    expect(res.body.filters.actions).toContain('integration.synced');
    const synced = res.body.items.find((i) => i.action === 'integration.synced');
    expect(synced.actorName).toBe('Forecast Owner');
    expect(synced.actorRole).toBe('owner');
    expect(synced.summary).toMatch(/Sandbox sync/);
    // Newest first.
    const times = res.body.items.map((i) => new Date(i.createdAt).getTime());
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('supports action-prefix, search and pagination filters; never leaks secrets', async () => {
    const prefix = await request(app).get(`${API}/activity?action=integration&limit=50`).set(auth(ownerToken));
    expect(prefix.status).toBe(200);
    expect(prefix.body.items.length).toBeGreaterThanOrEqual(4);
    expect(prefix.body.items.every((i) => i.action.startsWith('integration.'))).toBe(true);

    const search = await request(app).get(`${API}/activity?search=CSV`).set(auth(ownerToken));
    expect(search.status).toBe(200);
    expect(search.body.items.some((i) => /CSV/.test(i.summary))).toBe(true);

    const paged = await request(app).get(`${API}/activity?limit=2&page=2`).set(auth(ownerToken));
    expect(paged.body.items).toHaveLength(2);
    expect(paged.body.page).toBe(2);
    expect(paged.body.pages).toBeGreaterThan(5);

    const raw = JSON.stringify((await request(app).get(`${API}/activity?limit=100`).set(auth(ownerToken))).body);
    expect(raw).not.toMatch(/DEV-SECRET|ACCESS-SECRET|CLIENT-SECRET|REFRESH-SECRET/);
  });

  it('isolates activity between workspaces and requires authentication', async () => {
    const otherActivity = await request(app).get(`${API}/activity`).set(auth(otherToken));
    expect(otherActivity.status).toBe(200);
    expect(otherActivity.body.items.every((i) => !/Forecast Co|Search A|CSV Launch/.test(i.summary))).toBe(true);
    expect(otherActivity.body.items.map((i) => i.action)).not.toContain('budget.shift_applied');
    const anon = await request(app).get(`${API}/activity`);
    expect(anon.status).toBe(401);
  });
});
