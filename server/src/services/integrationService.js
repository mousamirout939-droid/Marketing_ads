import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { Integration } from '../models/Integration.js';
import { SyncLog } from '../models/SyncLog.js';
import { CHANNEL_IDS } from '../utils/constants.js';
import { addDays, dayKey, startOfUTCDay } from '../utils/dates.js';
import { round } from '../utils/metrics.js';
import { badRequest, forbidden, notFound } from '../utils/ApiError.js';
import { decryptJson, encryptJson, summarizeCredentials } from '../utils/crypto.js';
import { ConnectorError, normalizeDateKey, toNumber } from './connectors/base.js';
import { PROVIDERS, CREDENTIAL_KEYS, getConnector, providerMeta } from './connectors/index.js';
import { generateSandboxRows } from './connectors/sandbox.js';
import { logActivity } from './activityService.js';

export const CSV_COLUMNS = ['campaign', 'channel', 'date', 'impressions', 'clicks', 'leads', 'conversions', 'spend', 'revenue'];
export const CSV_TEMPLATE = `campaign,channel,date,impressions,clicks,leads,conversions,spend,revenue
Spring Launch - Search,google,2026-11-01,12400,610,48,31,820.50,3100.00
Spring Launch - Search,google,2026-11-02,13100,655,52,34,870.25,3350.00
Spring Launch - Social,facebook,2026-11-01,48200,920,64,39,640.00,2150.00
Retargeting - Email,email,2026-11-01,0,310,22,14,120.00,980.00
`;
const MAX_CSV_ROWS = 5000;
const MAX_RANGE_DAYS = 92;

const oid = (id) => new mongoose.Types.ObjectId(String(id));

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

/** Shape an Integration document for the API. Credentials are reduced to masked hints. */
export function viewIntegration(doc) {
  if (!doc) return null;
  const meta = PROVIDERS[doc.provider];
  let credentials = {};
  try {
    credentials = decryptJson(doc.encryptedCredentials);
  } catch {
    credentials = {};
  }
  return {
    provider: doc.provider,
    name: meta?.name || doc.provider,
    connected: true,
    status: doc.status,
    mode: doc.mode,
    accountId: doc.accountId,
    accountName: doc.accountName || '',
    credentialSummary: summarizeCredentials(credentials),
    autoSync: Boolean(doc.autoSync),
    lastSyncAt: doc.lastSyncAt || null,
    lastSyncStatus: doc.lastSyncStatus || '',
    lastError: doc.lastError || '',
    updatedAt: doc.updatedAt,
  };
}

async function metricsBySource(workspaceId) {
  const rows = await CampaignMetric.aggregate([
    { $match: { workspace: oid(workspaceId) } },
    {
      $group: {
        _id: '$source',
        rows: { $sum: 1 },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  return Object.fromEntries(
    rows.map((r) => [r._id, { rows: r.rows, spend: round(r.spend), revenue: round(r.revenue) }])
  );
}

export async function listIntegrations(workspaceId) {
  const [docs, logs, sources] = await Promise.all([
    Integration.find({ workspace: workspaceId }).select('+encryptedCredentials').sort({ provider: 1 }).lean(),
    SyncLog.find({ workspace: workspaceId }).sort({ createdAt: -1 }).limit(12).lean(),
    metricsBySource(workspaceId),
  ]);

  const providers = Object.values(PROVIDERS).map((meta) => {
    const doc = docs.find((d) => d.provider === meta.id);
    return {
      ...providerMeta(meta.id),
      provider: meta.id,
      name: meta.name,
      ...(doc
        ? viewIntegration(doc)
        : {
            connected: false,
            status: 'disconnected',
            mode: '',
            accountId: '',
            accountName: '',
            credentialSummary: {},
            autoSync: false,
            lastSyncAt: null,
            lastSyncStatus: '',
            lastError: '',
          }),
      logs: logs.filter((l) => l.provider === meta.id).slice(0, 3),
    };
  });

  return {
    providers,
    logs,
    sources,
    sandboxAllowed: env.allowConnectorSandbox,
    csvColumns: CSV_COLUMNS,
    csvTemplate: CSV_TEMPLATE,
    liveMetrics: {
      google_ads: sources.google_ads || { rows: 0, spend: 0, revenue: 0 },
      meta_ads: sources.meta_ads || { rows: 0, spend: 0, revenue: 0 },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Connect / test / disconnect                                         */
/* ------------------------------------------------------------------ */

export async function connectIntegration({ workspaceId, provider, mode, accountId, accountName, credentials = {}, autoSync = false, actor, ip }) {
  const meta = PROVIDERS[provider];
  if (!meta) throw badRequest('Unknown integration provider');
  const clean = {};
  for (const key of CREDENTIAL_KEYS) {
    if (credentials[key] !== undefined && credentials[key] !== null) clean[key] = String(credentials[key]).trim();
  }
  const effectiveMode = mode || 'sandbox';

  if (effectiveMode === 'live') {
    const missing = meta.validateLive(clean);
    if (missing.length) {
      throw badRequest(`Missing live credentials: ${missing.join('; ')}. Add them, or choose Sandbox mode to test the sync pipeline with synthetic rows.`);
    }
  } else {
    if (!env.allowConnectorSandbox) throw forbidden('Sandbox connectors are disabled on this server. Connect with live credentials instead.');
  }

  const allowedToStore = effectiveMode === 'live' ? clean : {};
  let doc = await Integration.findOne({ workspace: workspaceId, provider }).select('+encryptedCredentials');
  if (!doc) doc = new Integration({ workspace: workspaceId, provider });
  doc.mode = effectiveMode;
  doc.accountId = String(accountId).trim();
  doc.accountName = String(accountName || '').trim();
  doc.autoSync = Boolean(autoSync);
  doc.encryptedCredentials = encryptJson(allowedToStore);
  doc.status = 'connected';
  doc.lastError = '';
  doc.connectedBy = actor?._id;
  await doc.save();

  await logActivity(workspaceId, actor, {
    action: 'integration.connected',
    entityType: 'integration',
    entityId: provider,
    summary: `${effectiveMode === 'sandbox' ? 'Connected sandbox' : 'Connected live'} ${meta.name} for account ${doc.accountId}${effectiveMode === 'sandbox' ? ' (synthetic rows only, no ad API called)' : ''}.`,
    ip,
    meta: { provider, mode: effectiveMode },
  });

  return { integration: viewIntegration(doc.toObject()), message: `${meta.name} saved in ${effectiveMode} mode. Run a test connection or sync now.` };
}

export async function testIntegration({ workspaceId, provider, actor, ip }) {
  const meta = PROVIDERS[provider];
  if (!meta) throw badRequest('Unknown integration provider');
  const doc = await Integration.findOne({ workspace: workspaceId, provider }).select('+encryptedCredentials');
  if (!doc) throw badRequest(`Connect ${meta.name} before testing it.`);

  let ok = true;
  let message;
  try {
    if (doc.mode === 'sandbox') {
      message = `Sandbox mode is ready: a sync will generate synthetic rows labelled demo. No ${meta.name} API is called.`;
      if (!doc.accountName) doc.accountName = `Sandbox ${meta.name}`;
    } else {
      const connector = getConnector(provider);
      const result = await connector.testConnection({ accountId: doc.accountId, credentials: decryptJson(doc.encryptedCredentials) });
      ok = Boolean(result.ok);
      message = result.message || `${meta.name} connection succeeded.`;
      if (result.accountName) doc.accountName = result.accountName;
    }
    doc.status = ok ? 'connected' : 'error';
    doc.lastError = ok ? '' : message;
  } catch (error) {
    ok = false;
    message = error instanceof ConnectorError ? error.message : `Connection test failed: ${error.message}`;
    doc.status = 'error';
    doc.lastError = String(message).slice(0, 400);
  }
  await doc.save();

  await logActivity(workspaceId, actor, {
    action: 'integration.tested',
    entityType: 'integration',
    entityId: provider,
    summary: `${meta.name} connection test ${ok ? 'succeeded' : 'failed'} (${doc.mode}): ${message}`,
    ip,
    meta: { provider, mode: doc.mode, ok },
  });

  return { ok, message, provider, mode: doc.mode, accountName: doc.accountName, integration: viewIntegration(doc.toObject()) };
}

export async function disconnectIntegration({ workspaceId, provider, actor, ip }) {
  const meta = PROVIDERS[provider];
  if (!meta) throw badRequest('Unknown integration provider');
  const doc = await Integration.findOneAndDelete({ workspace: workspaceId, provider });
  if (!doc) throw notFound(`${meta.name} is not connected`);
  await logActivity(workspaceId, actor, {
    action: 'integration.disconnected',
    entityType: 'integration',
    entityId: provider,
    summary: `Disconnected ${meta.name}. Existing synced metrics were kept.`,
    ip,
    meta: { provider, accountId: doc.accountId },
  });
  return { message: `${meta.name} disconnected. Previously synced metrics were kept.` };
}

/* ------------------------------------------------------------------ */
/* Ingest (shared by sync and CSV import)                              */
/* ------------------------------------------------------------------ */

const CHANNEL_ALIASES = {
  google: 'google', googleads: 'google', adwords: 'google',
  facebook: 'facebook', facebookads: 'facebook', meta: 'facebook', metaads: 'facebook',
  instagram: 'instagram', instagramads: 'instagram', ig: 'instagram',
  linkedin: 'linkedin', linkedinads: 'linkedin',
  youtube: 'youtube', youtubeads: 'youtube',
  email: 'email', emailmarketing: 'email',
};

export function normalizeChannel(value) {
  const key = String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!key) return '';
  return CHANNEL_ALIASES[key] || (CHANNEL_IDS.includes(key) ? key : '');
}

function truncateName(name) {
  return String(name || 'Imported campaign').trim().slice(0, 120) || 'Imported campaign';
}

/**
 * Upsert metric rows and link them to campaigns.
 *  - Connector rows carry `campaignExternalId` and are matched on external id, then by name.
 *  - CSV rows carry only `campaignName` and are matched by name (case-insensitive).
 *  - Unknown campaigns are created when `createMissing` is true; for CSV imports a
 *    channel column is required to create one.
 */
export async function ingestRows({ workspaceId, provider, mode = 'live', rows = [], createMissing = true, defaultChannel = '', source, actor }) {
  const metricSource = source || (provider === 'csv' ? 'manual' : mode === 'sandbox' ? 'demo' : provider);
  const isConnector = provider !== 'csv';

  const campaigns = await Campaign.find({ workspace: workspaceId }).lean();

  const byExternal = new Map();
  const byName = new Map();
  for (const campaign of campaigns) {
    byName.set(campaign.name.trim().toLowerCase(), campaign);
    if (campaign.external?.externalId) byExternal.set(`${campaign.external.provider}:${campaign.external.externalId}`, campaign);
  }

  const groups = new Map();
  let skipped = 0;
  for (const raw of rows) {
    const date = normalizeDateKey(raw.date);
    const name = truncateName(raw.campaignName || raw.campaign || '');
    if (!date || !name) {
      skipped += 1;
      continue;
    }
    const externalId = raw.campaignExternalId ? String(raw.campaignExternalId) : '';
    const key = isConnector && externalId ? `ext:${externalId}` : `name:${name.toLowerCase()}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        name,
        externalId,
        channel: raw.channel || defaultChannel || '',
        rows: [],
      });
    }
    // Keep the first non-empty channel seen for the group.
    if (!groups.get(key).channel && raw.channel) groups.get(key).channel = raw.channel;
    groups.get(key).rows.push({ ...raw, date, name });
  }

  let records = 0;
  let createdCampaigns = 0;
  let matchedCampaigns = 0;
  const errors = [];
  const ops = [];
  const opKeys = new Set();

  for (const group of groups.values()) {
    let campaign = null;
    if (isConnector && group.externalId) campaign = byExternal.get(`${provider}:${group.externalId}`) || null;
    if (!campaign) campaign = byName.get(group.name.toLowerCase()) || null;
    const channel = group.channel || (campaign ? campaign.channel : '');

    if (!campaign) {
      if (!createMissing) {
        skipped += group.rows.length;
        errors.push({ row: group.rows[0]?.line || 0, message: `Campaign “${group.name}” does not exist and creating campaigns is turned off.` });
        continue;
      }
      if (!channel || !CHANNEL_IDS.includes(channel)) {
        skipped += group.rows.length;
        const message = `Campaign “${group.name}” does not exist yet and no valid channel was provided, so its rows were skipped.`;
        for (const row of group.rows) errors.push({ row: row.line || 0, message });
        continue;
      }
      const dates = group.rows.map((r) => new Date(`${r.date}T00:00:00.000Z`)).sort((a, b) => a - b);
      const startDate = dates[0];
      const endDate = dates[dates.length - 1];
      const totalSpend = round(group.rows.reduce((sum, r) => sum + toNumber(r.spend), 0));
      const days = Math.max(1, Math.round((endDate - startDate) / 86400000) + 1);
      // Give auto-created campaigns 25% headroom above the imported spend so utilisation starts sensible.
      const totalBudget = round(totalSpend * 1.25);
      campaign = await Campaign.create({
        workspace: workspaceId,
        createdBy: actor?._id,
        name: group.name,
        channel,
        status: 'active',
        objective: 'leads',
        description:
          provider === 'csv'
            ? 'Created automatically by CSV import.'
            : `Created automatically by ${PROVIDERS[provider]?.name || provider} ${mode === 'sandbox' ? 'sandbox ' : ''}sync.`,
        startDate,
        endDate,
        totalBudget,
        dailyBudget: round(totalBudget / days),
        demo: mode === 'sandbox',
        external: provider === 'csv' ? { provider: 'none' } : { provider, externalId: group.externalId || undefined, lastSyncedAt: new Date() },
      });
      createdCampaigns += 1;
      byName.set(campaign.name.trim().toLowerCase(), campaign.toObject());
      if (isConnector && group.externalId) byExternal.set(`${provider}:${group.externalId}`, campaign.toObject());
    } else {
      matchedCampaigns += 1;
      if (isConnector && group.externalId && (campaign.external?.externalId !== group.externalId || campaign.external?.provider !== provider)) {
        await Campaign.updateOne(
          { _id: campaign._id, workspace: workspaceId },
          { $set: { external: { provider, externalId: group.externalId, lastSyncedAt: new Date() } } }
        );
      }
    }

    for (const row of group.rows) {
      const date = new Date(`${row.date}T00:00:00.000Z`);
      const key = `${campaign._id}:${row.date}`;
      if (opKeys.has(key)) skipped += 1; // duplicate campaign+date in the same batch: last one wins
      opKeys.add(key);
      ops.push({
        updateOne: {
          filter: { campaign: campaign._id, date },
          update: {
            $set: {
              workspace: oid(workspaceId),
              campaign: campaign._id,
              date,
              channel: campaign.channel || channel,
              impressions: Math.round(toNumber(row.impressions)),
              clicks: Math.round(toNumber(row.clicks)),
              leads: round(toNumber(row.leads)),
              conversions: round(toNumber(row.conversions)),
              spend: round(toNumber(row.spend)),
              revenue: round(toNumber(row.revenue)),
              source: metricSource,
            },
          },
          upsert: true,
        },
      });
    }
  }

  if (ops.length) {
    await CampaignMetric.bulkWrite(ops, { ordered: false });
    records = ops.length;
  }

  const allDates = rows.map((r) => normalizeDateKey(r.date)).filter(Boolean).sort();
  return {
    records,
    createdCampaigns,
    matchedCampaigns,
    skipped,
    errors,
    dateFrom: allDates[0] || null,
    dateTo: allDates[allDates.length - 1] || null,
  };
}

/* ------------------------------------------------------------------ */
/* Sync                                                                */
/* ------------------------------------------------------------------ */

function resolveSyncWindow({ since, until }) {
  const today = startOfUTCDay(new Date());
  const from = since ? startOfUTCDay(new Date(since)) : addDays(today, -6);
  const to = until ? startOfUTCDay(new Date(until)) : today;
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw badRequest('Enter valid sync dates');
  if (to < from) throw badRequest('The sync end date must be on or after the start date');
  if (Math.round((to - from) / 86400000) > MAX_RANGE_DAYS) throw badRequest(`Sync windows are limited to ${MAX_RANGE_DAYS} days. Run it in parts.`);
  return { from, to };
}

/**
 * Run a sync for one provider. Failures are recorded on the integration and in
 * the sync log, and returned as `{ ok: false }` so the UI can show what went wrong.
 */
export async function syncIntegration({ workspaceId, provider, since, until, actor, ip, trigger = 'manual' }) {
  const meta = PROVIDERS[provider];
  if (!meta) throw badRequest('Unknown integration provider');
  const doc = await Integration.findOne({ workspace: workspaceId, provider }).select('+encryptedCredentials');
  if (!doc) throw badRequest(`Connect ${meta.name} before syncing.`);
  const { from, to } = resolveSyncWindow({ since, until });
  const startedAt = Date.now();
  const fromKey = dayKey(from);
  const toKey = dayKey(to);

  const writeLog = (status, payload) =>
    SyncLog.create({
      workspace: workspaceId,
      provider,
      integration: doc._id,
      mode: doc.mode,
      status,
      dateFrom: from,
      dateTo: to,
      durationMs: Date.now() - startedAt,
      triggeredBy: trigger,
      user: actor?._id,
      userName: actor?.name || 'Scheduler',
      ...payload,
    });

  try {
    let rows;
    if (doc.mode === 'sandbox') {
      rows = generateSandboxRows(doc, from, to);
    } else {
      const connector = getConnector(provider);
      const credentials = decryptJson(doc.encryptedCredentials);
      rows = await connector.fetchMetrics({ accountId: doc.accountId, credentials, since: fromKey, until: toKey });
    }

    const result = await ingestRows({ workspaceId, provider, mode: doc.mode, rows, createMissing: true, defaultChannel: meta.defaultChannel, actor });
    const message =
      result.records === 0
        ? `${meta.name} returned no rows for ${fromKey} → ${toKey}.`
        : doc.mode === 'sandbox'
          ? `Sandbox sync wrote ${result.records} synthetic rows (labelled demo — not data from ${meta.name}) across ${result.createdCampaigns} new and ${result.matchedCampaigns} existing campaigns.`
          : `Synced ${result.records} rows from ${meta.name} across ${result.createdCampaigns} new and ${result.matchedCampaigns} existing campaigns.`;

    doc.lastSyncAt = new Date();
    doc.lastSyncStatus = 'success';
    doc.lastError = '';
    doc.status = 'connected';
    await doc.save();

    const log = await writeLog('success', {
      records: result.records,
      createdCampaigns: result.createdCampaigns,
      matchedCampaigns: result.matchedCampaigns,
      skipped: result.skipped,
      message,
    });
    await logActivity(workspaceId, actor, {
      action: 'integration.synced',
      entityType: 'integration',
      entityId: provider,
      summary: message,
      ip,
      meta: { provider, mode: doc.mode, records: result.records, createdCampaigns: result.createdCampaigns, matchedCampaigns: result.matchedCampaigns, from: fromKey, to: toKey },
    });
    return { ok: true, message, provider, mode: doc.mode, records: result.records, createdCampaigns: result.createdCampaigns, matchedCampaigns: result.matchedCampaigns, skipped: result.skipped, dateFrom: fromKey, dateTo: toKey, log, integration: viewIntegration(doc.toObject()) };
  } catch (error) {
    const message = error instanceof ConnectorError ? error.message : `Sync failed: ${error.message}`;
    doc.lastSyncAt = new Date();
    doc.lastSyncStatus = 'error';
    doc.lastError = String(message).slice(0, 400);
    await doc.save();
    const log = await writeLog('error', { message: doc.lastError });
    await logActivity(workspaceId, actor, {
      action: 'integration.sync_failed',
      entityType: 'integration',
      entityId: provider,
      summary: `${meta.name} sync failed: ${doc.lastError}`,
      ip,
      meta: { provider, mode: doc.mode, from: fromKey, to: toKey },
    });
    return { ok: false, message: doc.lastError, provider, mode: doc.mode, dateFrom: fromKey, dateTo: toKey, log, integration: viewIntegration(doc.toObject()) };
  }
}

export async function listSyncLogs(workspaceId, { page = 1, limit = 20, provider } = {}) {
  const filter = { workspace: workspaceId };
  if (provider) filter.provider = provider;
  const [items, total] = await Promise.all([
    SyncLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    SyncLog.countDocuments(filter),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / limit)), limit };
}

/* ------------------------------------------------------------------ */
/* CSV import                                                          */
/* ------------------------------------------------------------------ */

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF, BOM). */
export function parseCsvTable(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => String(cell).trim() !== ''));
}

const HEADER_ALIASES = {
  campaign: 'campaign', campaignname: 'campaign', name: 'campaign',
  channel: 'channel', source: 'channel',
  date: 'date', day: 'date',
  impressions: 'impressions', impressionscount: 'impressions',
  clicks: 'clicks', linkclicks: 'clicks',
  leads: 'leads',
  conversions: 'conversions',
  spend: 'spend', cost: 'spend', amountspent: 'spend',
  revenue: 'revenue', value: 'revenue', conversionvalue: 'revenue',
};

function parseRowNumber(value) {
  const text = String(value ?? '').replace(/[$,\s]/g, '');
  if (!text) return 0;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) return NaN;
  return number;
}

/** Import campaign metrics from CSV text. Bad rows are reported, valid rows are still imported. */
export async function importCsv({ workspaceId, csv, createMissing = true, actor, ip }) {
  const table = parseCsvTable(csv);
  if (table.length < 2) throw badRequest('The CSV needs a header row and at least one data row.');
  const header = table[0].map((h) => HEADER_ALIASES[String(h).toLowerCase().replace(/[^a-z0-9]/g, '')] || null);
  const col = Object.fromEntries(header.map((name, index) => [name, index]).filter(([name]) => name));
  if (col.campaign === undefined) throw badRequest('The CSV is missing a "campaign" column.');
  if (col.date === undefined) throw badRequest('The CSV is missing a "date" column.');
  if (table.length - 1 > MAX_CSV_ROWS) throw badRequest(`Import at most ${MAX_CSV_ROWS} rows at a time.`);

  const startedAt = Date.now();
  const rows = [];
  const errors = [];
  for (let i = 1; i < table.length; i += 1) {
    const cells = table[i];
    const line = i + 1;
    const pick = (name) => (col[name] === undefined ? '' : String(cells[col[name]] ?? '').trim());
    const campaignName = pick('campaign');
    if (!campaignName) {
      errors.push({ row: line, message: 'Campaign name is empty.' });
      continue;
    }
    const rawDate = pick('date');
    let date = normalizeDateKey(rawDate);
    if (!date) {
      const parsed = rawDate ? new Date(rawDate) : null;
      if (parsed && !Number.isNaN(parsed.getTime())) date = dayKey(parsed);
    }
    if (!date) {
      errors.push({ row: line, message: `Date “${rawDate || '(empty)'}” is not valid. Use YYYY-MM-DD.` });
      continue;
    }
    const rawChannel = pick('channel');
    const channel = normalizeChannel(rawChannel);
    if (rawChannel && !channel) {
      errors.push({ row: line, message: `Channel “${rawChannel}” is not one of: google, facebook, instagram, linkedin, youtube, email.` });
      continue;
    }
    const numbers = {};
    let badField = null;
    for (const field of ['impressions', 'clicks', 'leads', 'conversions', 'spend', 'revenue']) {
      numbers[field] = parseRowNumber(pick(field));
      if (Number.isNaN(numbers[field])) {
        badField = field;
        break;
      }
    }
    if (badField) {
      errors.push({ row: line, message: `“${pick(badField)}” is not a valid non-negative number for ${badField}.` });
      continue;
    }
    rows.push({ line, campaignName: campaignName.slice(0, 120), channel, date, ...numbers });
  }

  if (!rows.length) {
    throw badRequest(
      `No rows could be imported. ${errors[0]?.message || 'Check the CSV format.'}`,
      errors.slice(0, 10).map((e) => ({ field: `row ${e.row}`, message: e.message }))
    );
  }

  const result = await ingestRows({ workspaceId, provider: 'csv', mode: 'manual', rows, createMissing, defaultChannel: '', source: 'manual', actor });
  const allErrors = [...errors, ...result.errors].sort((a, b) => a.row - b.row);
  const message =
    result.records > 0
      ? `Imported ${result.records} metric rows from CSV (${result.createdCampaigns} new campaign${result.createdCampaigns === 1 ? '' : 's'}, ${result.matchedCampaigns} matched)${allErrors.length ? `; ${allErrors.length} row${allErrors.length === 1 ? '' : 's'} skipped` : ''}.`
      : `No rows were imported. ${allErrors[0]?.message || 'Check the CSV format.'}`;

  const dates = rows.map((r) => r.date).sort();
  const log = await SyncLog.create({
    workspace: workspaceId,
    provider: 'csv',
    mode: 'manual',
    status: result.records > 0 ? 'success' : 'error',
    records: result.records,
    createdCampaigns: result.createdCampaigns,
    matchedCampaigns: result.matchedCampaigns,
    skipped: result.skipped + errors.length,
    dateFrom: dates.length ? new Date(`${dates[0]}T00:00:00.000Z`) : undefined,
    dateTo: dates.length ? new Date(`${dates[dates.length - 1]}T00:00:00.000Z`) : undefined,
    message: message.slice(0, 500),
    durationMs: Date.now() - startedAt,
    triggeredBy: 'manual',
    user: actor?._id,
    userName: actor?.name || '',
  });

  await logActivity(workspaceId, actor, {
    action: 'data.imported',
    entityType: 'integration',
    entityId: 'csv',
    summary: message,
    ip,
    meta: { records: result.records, createdCampaigns: result.createdCampaigns, matchedCampaigns: result.matchedCampaigns, skipped: result.skipped + errors.length },
  });

  return {
    ok: result.records > 0,
    message,
    imported: result.records,
    skipped: result.skipped + errors.length,
    createdCampaigns: result.createdCampaigns,
    matchedCampaigns: result.matchedCampaigns,
    dateFrom: dates[0] || null,
    dateTo: dates[dates.length - 1] || null,
    errors: allErrors.slice(0, 50),
    errorCount: allErrors.length,
    log,
  };
}

/** Run syncs for every live integration with autoSync enabled (called by the scheduler). */
export async function runAutoSyncs() {
  const docs = await Integration.find({ mode: 'live', autoSync: true, status: 'connected' }).select('workspace provider').lean();
  const results = [];
  for (const doc of docs) {
    results.push(
      await syncIntegration({
        workspaceId: doc.workspace,
        provider: doc.provider,
        since: dayKey(addDays(startOfUTCDay(new Date()), -1)),
        until: dayKey(startOfUTCDay(new Date())),
        actor: null,
        trigger: 'scheduler',
      }).catch((error) => ({ ok: false, provider: doc.provider, message: error.message }))
    );
  }
  return results;
}
