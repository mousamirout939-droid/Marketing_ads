import { beforeAll, afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Campaign } from '../src/models/Campaign.js';
import { CampaignMetric } from '../src/models/CampaignMetric.js';
import { Lead } from '../src/models/Lead.js';
import { Notification } from '../src/models/Notification.js';
import { Budget } from '../src/models/Budget.js';

const app = createApp();
const API = '/api';
const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/orbit_marketing_test';

let ownerToken;
let owner;
let viewerToken;
let campaignId;
let secondToken;

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Decode(value) {
  let bits = '';
  for (const char of value) bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function totp(secret) {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const start = digest[digest.length - 1] & 15;
  const value = ((digest[start] & 127) << 24 | (digest[start + 1] & 255) << 16 | (digest[start + 2] & 255) << 8 | (digest[start + 3] & 255)) % 1000000;
  return value.toString().padStart(6, '0');
}

async function registerUser(payload) {
  const res = await request(app).post(`${API}/auth/register`).send(payload);
  expect(res.status).toBe(201);
  return res.body;
}

beforeAll(async () => {
  await connectDB(mongoUri);
  await mongoose.connection.dropDatabase();
  const body = await registerUser({
    name: 'Test Owner',
    email: 'owner@test.orbit',
    password: 'Password123!',
    company: 'Test Co',
  });
  ownerToken = body.token;
  owner = body.user;

  const viewer = await request(app)
    .post(`${API}/team`)
    .set(auth(ownerToken))
    .send({ name: 'Read Only', email: 'viewer@test.orbit', role: 'viewer' });
  expect(viewer.status).toBe(201);
  const login = await request(app)
    .post(`${API}/auth/login`)
    .send({ email: 'viewer@test.orbit', password: viewer.body.temporaryPassword });
  expect(login.status).toBe(200);
  viewerToken = login.body.token;

  const second = await registerUser({
    name: 'Second Owner',
    email: 'second@test.orbit',
    password: 'Password123!',
    company: 'Other Co',
  });
  secondToken = second.token;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await disconnectDB();
});

beforeEach(async () => {
  await Lead.deleteMany({ workspace: owner._id });
});

describe('authentication and security', () => {
  it('rejects unauthenticated API requests', async () => {
    const res = await request(app).get(`${API}/dashboard`);
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('returns the signed-in profile from the auth cookie', async () => {
    const login = await request(app).post(`${API}/auth/login`).send({ email: 'owner@test.orbit', password: 'Password123!' });
    expect(login.status).toBe(200);
    const cookie = login.headers['set-cookie'].join(';');
    const me = await request(app).get(`${API}/auth/me`).set('Cookie', cookie);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('owner@test.orbit');
    expect(me.body.user.password).toBeUndefined();
  });

  it('rejects a wrong password without leaking which field failed', async () => {
    const res = await request(app).post(`${API}/auth/login`).send({ email: 'owner@test.orbit', password: 'WrongPassword1' });
    expect(res.status).toBe(401);
    expect(res.body.message).toMatch(/incorrect/i);
  });

  it('enables TOTP and requires it for login', async () => {
    const setup = await request(app).post(`${API}/auth/2fa/setup`).set(auth(ownerToken));
    expect(setup.status).toBe(200);
    expect(setup.body.secret).toBeTruthy();
    const code = totp(setup.body.secret);
    const enable = await request(app).post(`${API}/auth/2fa/enable`).set(auth(ownerToken)).send({ code });
    expect(enable.status).toBe(200);
    const withoutCode = await request(app).post(`${API}/auth/login`).send({ email: 'owner@test.orbit', password: 'Password123!' });
    expect(withoutCode.status).toBe(401);
    expect(withoutCode.body.code).toBe('TWO_FACTOR_REQUIRED');
    const withCode = await request(app).post(`${API}/auth/login`).send({ email: 'owner@test.orbit', password: 'Password123!', twoFactorCode: totp(setup.body.secret) });
    expect(withCode.status).toBe(200);
  });

  it('validates registration input', async () => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send({ name: 'x', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(422);
    expect(res.body.details.length).toBeGreaterThan(0);
  });

  it('enforces viewer role permissions', async () => {
    const res = await request(app).post(`${API}/campaigns`).set(auth(viewerToken)).send({
      name: 'Viewer campaign',
      channel: 'google',
      startDate: new Date().toISOString(),
      endDate: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(res.status).toBe(403);
  });
});

describe('campaigns and budgets', () => {
  it('creates, searches, updates and pauses a campaign with an auto-created budget', async () => {
    const create = await request(app)
      .post(`${API}/campaigns`)
      .set(auth(ownerToken))
      .send({
        name: 'Integration Test Search',
        channel: 'google',
        status: 'active',
        objective: 'leads',
        startDate: new Date(Date.now() - 30 * 86400000).toISOString(),
        endDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        totalBudget: 5000,
        dailyBudget: 60,
        tags: ['test'],
      });
    expect(create.status).toBe(201);
    campaignId = create.body.campaign._id;

    const budget = await Budget.findOne({ campaign: campaignId });
    expect(budget).toBeTruthy();
    expect(budget.amount).toBe(5000);

    const list = await request(app).get(`${API}/campaigns?search=Integration&status=active`).set(auth(ownerToken));
    expect(list.status).toBe(200);
    expect(list.body.items.some((c) => c._id === campaignId)).toBe(true);

    const update = await request(app)
      .put(`${API}/campaigns/${campaignId}`)
      .set(auth(ownerToken))
      .send({ name: 'Integration Test Search v2', totalBudget: 6200 });
    expect(update.status).toBe(200);

    const pause = await request(app).patch(`${API}/campaigns/${campaignId}/status`).set(auth(ownerToken)).send({ status: 'paused' });
    expect(pause.status).toBe(200);
    expect(pause.body.campaign.status).toBe('paused');
  });

  it('isolates campaigns between workspaces', async () => {
    const res = await request(app).get(`${API}/campaigns/${campaignId}`).set(auth(secondToken));
    expect(res.status).toBe(404);
    const list = await request(app).get(`${API}/campaigns`).set(auth(secondToken));
    expect(list.body.items.every((c) => c.workspace !== owner._id)).toBe(true);
  });

  it('calculates analytics from metric records and generates budget alerts', async () => {
    await CampaignMetric.create({
      workspace: owner._id,
      campaign: campaignId,
      channel: 'google',
      date: new Date(),
      impressions: 10000,
      clicks: 500,
      leads: 40,
      conversions: 12,
      spend: 6000,
      revenue: 12000,
      source: 'manual',
    });
    const analytics = await request(app).get(`${API}/analytics?range=today`).set(auth(ownerToken));
    expect(analytics.status).toBe(200);
    expect(analytics.body.totals.impressions).toBe(10000);
    expect(analytics.body.totals.ctr).toBe(5);
    expect(analytics.body.totals.roi).toBe(100);

    const alert = await request(app).post(`${API}/budgets/check-alerts`).set(auth(ownerToken));
    expect(alert.status).toBe(200);
    expect(alert.body.created).toBeGreaterThan(0);
    const notification = await Notification.findOne({ workspace: owner._id, type: 'budget_alert' });
    expect(notification).toBeTruthy();
  });

  it('deletes a campaign with its metrics', async () => {
    const res = await request(app).delete(`${API}/campaigns/${campaignId}`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    expect(await Campaign.findById(campaignId)).toBeNull();
    expect(await CampaignMetric.countDocuments({ campaign: campaignId })).toBe(0);
  });
});

describe('leads', () => {
  it('creates, assigns and converts a lead while notifying the workspace', async () => {
    const created = await request(app)
      .post(`${API}/leads`)
      .set(auth(ownerToken))
      .send({ name: 'Jordan Blake', email: 'jordan@example.com', company: 'Blake Co', source: 'linkedin', value: 4200 });
    expect(created.status).toBe(201);
    const id = created.body.lead._id;

    const assign = await request(app).patch(`${API}/leads/${id}/assign`).set(auth(ownerToken)).send({ assignedTo: owner._id });
    expect(assign.status).toBe(200);

    const converted = await request(app).post(`${API}/leads/${id}/convert`).set(auth(ownerToken)).send({ value: 5000 });
    expect(converted.status).toBe(200);
    expect(converted.body.lead.status).toBe('won');
    expect(converted.body.lead.value).toBe(5000);

    const list = await request(app).get(`${API}/leads?status=won&search=Jordan`).set(auth(ownerToken));
    expect(list.status).toBe(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.summary.wonValue).toBe(5000);
  });
});

describe('dashboard, notifications and reports', () => {
  it('returns dashboard KPIs', async () => {
    const res = await request(app).get(`${API}/dashboard?range=30d`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('kpis.roi');
    expect(res.body.series.length).toBe(30);
  });

  it('lists and marks notifications as read', async () => {
    await request(app)
      .post(`${API}/leads`)
      .set(auth(ownerToken))
      .send({ name: 'Notify Tester', email: 'notify@example.com', source: 'email' });
    const list = await request(app).get(`${API}/notifications`).set(auth(ownerToken));
    expect(list.status).toBe(200);
    expect(list.body.unread).toBeGreaterThan(0);
    const all = await request(app).patch(`${API}/notifications/read-all`).set(auth(ownerToken));
    expect(all.status).toBe(200);
    const after = await request(app).get(`${API}/notifications`).set(auth(ownerToken));
    expect(after.body.unread).toBe(0);
  });

  it.each(['csv', 'pdf', 'xlsx'])('downloads a %s report', async (format) => {
    const res = await request(app)
      .get(`${API}/reports/export?format=${format}&range=30d`)
      .set(auth(ownerToken))
      .buffer(true)
      .parse((res, cb) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain(`.${format}`);
    expect(res.body.length).toBeGreaterThan(100);
  });

  it('returns rule-based insights', async () => {
    const res = await request(app).get(`${API}/insights?range=30d`).set(auth(ownerToken));
    expect(res.status).toBe(200);
    expect(res.body.healthScore).toBeGreaterThan(0);
    expect(Array.isArray(res.body.insights)).toBe(true);
  });
});
