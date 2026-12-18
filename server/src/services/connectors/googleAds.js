import { ConnectorError, normalizeDateKey, requestJson, toNumber } from './base.js';

/**
 * Google Ads connector (REST API v18).
 * Credentials: developerToken + (accessToken | clientId + clientSecret + refreshToken),
 * optional loginCustomerId when querying through a manager account.
 * Docs: https://developers.google.com/google-ads/api/rest/common/search
 */
const API_VERSION = 'v18';
const PROVIDER = 'Google Ads';

const cleanId = (value) => String(value || '').replace(/[^0-9]/g, '');

async function accessTokenFor(credentials) {
  if (credentials.accessToken) return credentials.accessToken;
  const { clientId, clientSecret, refreshToken } = credentials;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new ConnectorError('Google Ads needs an access token, or a client ID, client secret and refresh token so Orbit can request one.', 'MISSING_CREDENTIALS');
  }
  const payload = await requestJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token' }),
    provider: PROVIDER,
  });
  if (!payload.access_token) throw new ConnectorError('Google OAuth did not return an access token. Re-authorise the integration.', 'OAUTH_ERROR');
  return payload.access_token;
}

async function search({ accountId, credentials, query }) {
  const customerId = cleanId(accountId);
  if (customerId.length !== 10) {
    throw new ConnectorError('Google Ads customer IDs have 10 digits (for example 123-456-7890).', 'INVALID_ACCOUNT');
  }
  const token = await accessTokenFor(credentials);
  const headers = {
    Authorization: `Bearer ${token}`,
    'developer-token': credentials.developerToken,
    'Content-Type': 'application/json',
  };
  const managerId = cleanId(credentials.loginCustomerId);
  if (managerId) headers['login-customer-id'] = managerId;

  const payload = await requestJson(`https://googleads.googleapis.com/${API_VERSION}/customers/${customerId}/googleAds:search`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query }),
    provider: PROVIDER,
  });
  return payload.results || [];
}

export const googleAdsConnector = {
  async testConnection({ accountId, credentials }) {
    const rows = await search({
      accountId,
      credentials,
      query: 'SELECT customer.id, customer.descriptive_name, customer.currency_code FROM customer LIMIT 1',
    });
    const customer = rows[0]?.customer || {};
    const name = customer.descriptiveName || `Google Ads ${cleanId(accountId)}`;
    return { ok: true, accountName: name, message: `Connected to ${name}${customer.currencyCode ? ` (${customer.currencyCode})` : ''}.` };
  },

  async fetchMetrics({ accountId, credentials, since, until }) {
    const query = `
      SELECT campaign.id, campaign.name, campaign.status, segments.date,
             metrics.impressions, metrics.clicks, metrics.cost_micros,
             metrics.conversions, metrics.conversions_value
      FROM campaign
      WHERE segments.date BETWEEN '${since}' AND '${until}'
        AND campaign.status != 'REMOVED'`;
    const rows = await search({ accountId, credentials, query });
    return rows
      .map((row) => {
        const date = normalizeDateKey(row.segments?.date);
        if (!date || !row.campaign?.id) return null;
        const conversions = toNumber(row.metrics?.conversions);
        return {
          campaignExternalId: String(row.campaign.id),
          campaignName: row.campaign.name || `Google Ads campaign ${row.campaign.id}`,
          date,
          channel: 'google',
          impressions: Math.round(toNumber(row.metrics?.impressions)),
          clicks: Math.round(toNumber(row.metrics?.clicks)),
          spend: toNumber(row.metrics?.costMicros) / 1_000_000,
          // Google Ads reports conversions; lead-gen accounts treat them as leads.
          conversions,
          leads: conversions,
          revenue: toNumber(row.metrics?.conversionsValue),
        };
      })
      .filter(Boolean);
  },
};
