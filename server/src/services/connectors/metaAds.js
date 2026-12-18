import { ConnectorError, normalizeDateKey, requestJson, toNumber } from './base.js';

/**
 * Meta Marketing API connector (Graph API v21.0).
 * Credentials: accessToken (required); appSecret optional (used for appsecret_proof).
 * Docs: https://developers.facebook.com/docs/marketing-api/insights
 */
const GRAPH_VERSION = 'v21.0';
const PROVIDER = 'Meta Ads';
const LEAD_ACTIONS = ['lead', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead', 'onsite_conversion.messaging_conversation_started_7d'];
const PURCHASE_ACTIONS = ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'];

const cleanId = (value) => String(value || '').replace(/^act_/i, '').replace(/[^0-9]/g, '');

function actionValue(list, names) {
  if (!Array.isArray(list)) return 0;
  return list.reduce((total, item) => (names.includes(item.action_type) ? total + toNumber(item.value) : total), 0);
}

async function graphGet(path, params, credentials) {
  const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`);
  for (const [key, value] of Object.entries({ ...params, access_token: credentials.accessToken })) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }
  if (credentials.appSecret) {
    const { createHmac } = await import('node:crypto');
    url.searchParams.set('appsecret_proof', createHmac('sha256', credentials.appSecret).update(credentials.accessToken).digest('hex'));
  }
  return requestJson(url.toString(), { provider: PROVIDER });
}

export const metaAdsConnector = {
  async testConnection({ accountId, credentials }) {
    const id = cleanId(accountId);
    if (!id) throw new ConnectorError('Enter the Meta ad account ID (the number after act_).', 'INVALID_ACCOUNT');
    const payload = await graphGet(`act_${id}`, { fields: 'id,name,currency,account_status' }, credentials);
    const name = payload.name || `Meta ad account ${id}`;
    return { ok: true, accountName: name, message: `Connected to ${name}${payload.currency ? ` (${payload.currency})` : ''}.` };
  },

  async fetchMetrics({ accountId, credentials, since, until }) {
    const id = cleanId(accountId);
    if (!id) throw new ConnectorError('Enter the Meta ad account ID (the number after act_).', 'INVALID_ACCOUNT');
    const params = {
      level: 'campaign',
      time_increment: 1,
      time_range: JSON.stringify({ since, until }),
      fields: 'campaign_id,campaign_name,impressions,clicks,spend,actions,action_values',
      limit: 500,
    };
    const rows = [];
    let payload = await graphGet(`act_${id}/insights`, params, credentials);
    let pages = 0;
    while (payload) {
      for (const row of payload.data || []) {
        const date = normalizeDateKey(row.date_start);
        if (!date || !row.campaign_id) continue;
        const conversions = actionValue(row.actions, PURCHASE_ACTIONS);
        const leads = actionValue(row.actions, LEAD_ACTIONS);
        rows.push({
          campaignExternalId: String(row.campaign_id),
          campaignName: row.campaign_name || `Meta campaign ${row.campaign_id}`,
          date,
          channel: 'facebook',
          impressions: Math.round(toNumber(row.impressions)),
          clicks: Math.round(toNumber(row.clicks)),
          spend: toNumber(row.spend),
          leads,
          conversions: conversions || leads,
          revenue: actionValue(row.action_values, PURCHASE_ACTIONS),
        });
      }
      pages += 1;
      const next = payload.paging?.next;
      if (!next || pages >= 10) break;
      payload = await requestJson(next, { provider: PROVIDER });
    }
    return rows;
  },
};
