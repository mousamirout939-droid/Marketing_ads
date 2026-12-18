import { addDays, dayKey, startOfUTCDay } from '../../utils/dates.js';
import { round } from '../../utils/metrics.js';

/**
 * Sandbox connector output. These rows are deterministic synthetic numbers so
 * the full sync → campaign → metrics → dashboard pipeline can be tested without
 * ad-platform credentials. They are stored with `source: 'demo'` (never as
 * google_ads / meta_ads) and auto-created campaigns are flagged `demo: true`.
 */
const BLUEPRINTS = {
  google_ads: [
    { id: 'search-brand', name: '[Sandbox] Search — Brand', channel: 'google', baseSpend: 92, cpc: 0.85, cpa: 16, aov: 86 },
    { id: 'search-high-intent', name: '[Sandbox] Search — High Intent', channel: 'google', baseSpend: 128, cpc: 1.75, cpa: 31, aov: 124 },
    { id: 'youtube-demand', name: '[Sandbox] YouTube Demand Gen', channel: 'youtube', baseSpend: 58, cpc: 0.55, cpa: 36, aov: 78 },
  ],
  meta_ads: [
    { id: 'prospecting', name: '[Sandbox] Meta Prospecting', channel: 'facebook', baseSpend: 118, cpc: 0.75, cpa: 29, aov: 92 },
    { id: 'retargeting', name: '[Sandbox] Meta Retargeting', channel: 'facebook', baseSpend: 68, cpc: 0.5, cpa: 14, aov: 112 },
    { id: 'stories', name: '[Sandbox] Instagram Stories', channel: 'instagram', baseSpend: 76, cpc: 0.65, cpa: 25, aov: 88 },
  ],
};

const WEEKDAY_FACTOR = [0.82, 0.96, 1.03, 1.05, 1.04, 0.98, 0.88]; // Sun..Sat

/** Deterministic pseudo-random number in [0,1) from a string seed (FNV-1a + mulberry32-ish). */
function seeded(seed) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSandboxRows(integration, from, to) {
  const provider = integration.provider;
  const blueprints = BLUEPRINTS[provider] || [];
  const accountKey = String(integration.accountId || 'sandbox');
  const start = startOfUTCDay(from);
  const end = startOfUTCDay(to);
  const rows = [];

  for (let cursor = new Date(start); cursor <= end; cursor = addDays(cursor, 1)) {
    const date = dayKey(cursor);
    const weekday = WEEKDAY_FACTOR[cursor.getUTCDay()];
    for (const bp of blueprints) {
      const rnd = seeded(`${accountKey}:${provider}:${bp.id}:${date}`);
      const noiseSpend = 0.84 + rnd() * 0.32;
      const noiseCpc = 0.9 + rnd() * 0.2;
      const noiseCpa = 0.88 + rnd() * 0.24;
      const noiseAov = 0.9 + rnd() * 0.2;
      const spend = round(bp.baseSpend * weekday * noiseSpend * (1 + cursor.getUTCDate() * 0.004));
      const clicks = Math.max(1, Math.round(spend / (bp.cpc * noiseCpc)));
      const impressions = Math.round(clicks * (38 + rnd() * 18));
      // Whole counts, like the seeded demo data, so dashboard totals stay readable.
      const conversions = Math.max(1, Math.round(spend / (bp.cpa * noiseCpa)));
      const leads = Math.max(conversions, Math.round(conversions * 1.15));
      const revenue = round(conversions * bp.aov * noiseAov);
      rows.push({
        campaignExternalId: `sandbox-${provider}-${bp.id}`,
        campaignName: bp.name,
        date,
        channel: bp.channel,
        impressions,
        clicks,
        spend,
        leads,
        conversions,
        revenue,
      });
    }
  }
  return rows;
}
