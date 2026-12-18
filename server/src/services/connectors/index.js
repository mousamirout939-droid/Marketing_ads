export { ConnectorError } from './base.js';
export { googleAdsConnector } from './googleAds.js';
export { metaAdsConnector } from './metaAds.js';
import { googleAdsConnector } from './googleAds.js';
import { metaAdsConnector } from './metaAds.js';

/**
 * Provider registry. `credentialFields` drives the connect form in the UI;
 * `validateLive` lists what is missing before a live connection is saved.
 */
export const PROVIDERS = {
  google_ads: {
    id: 'google_ads',
    name: 'Google Ads',
    color: '#4285F4',
    defaultChannel: 'google',
    docsUrl: 'https://developers.google.com/google-ads/api/docs/start',
    accountIdLabel: 'Customer ID (10 digits)',
    accountIdPlaceholder: '123-456-7890',
    description: 'Pulls campaign impressions, clicks, cost and conversions from the Google Ads API (v18).',
    credentialFields: [
      { name: 'developerToken', label: 'Developer token', secret: true, hint: 'From your Google Ads manager account → API Center.' },
      { name: 'accessToken', label: 'Access token', secret: true, hint: 'Short-lived OAuth token. Leave blank if you provide the refresh fields below.' },
      { name: 'clientId', label: 'OAuth client ID', secret: false },
      { name: 'clientSecret', label: 'OAuth client secret', secret: true },
      { name: 'refreshToken', label: 'Refresh token', secret: true, hint: 'Orbit exchanges this for access tokens on each sync.' },
      { name: 'loginCustomerId', label: 'Manager account ID (optional)', secret: false, hint: 'Only when querying through a manager (MCC) account.' },
    ],
    validateLive(credentials) {
      const missing = [];
      if (!credentials.developerToken) missing.push('developer token');
      if (!credentials.accessToken && !(credentials.clientId && credentials.clientSecret && credentials.refreshToken)) {
        missing.push('access token (or OAuth client ID, client secret and refresh token)');
      }
      return missing;
    },
  },
  meta_ads: {
    id: 'meta_ads',
    name: 'Meta Ads',
    color: '#1877F2',
    defaultChannel: 'facebook',
    docsUrl: 'https://developers.facebook.com/docs/marketing-api/insights',
    accountIdLabel: 'Ad account ID',
    accountIdPlaceholder: 'act_1234567890',
    description: 'Pulls daily campaign insights (spend, clicks, leads, purchases) from the Meta Marketing API (v21.0).',
    credentialFields: [
      { name: 'accessToken', label: 'System user access token', secret: true, hint: 'Needs ads_read permission on the ad account.' },
      { name: 'appSecret', label: 'App secret (optional)', secret: true, hint: 'Used to sign requests with appsecret_proof.' },
    ],
    validateLive(credentials) {
      return credentials.accessToken ? [] : ['access token'];
    },
  },
};

export const CREDENTIAL_KEYS = [...new Set(Object.values(PROVIDERS).flatMap((p) => p.credentialFields.map((f) => f.name)))];

export function getConnector(provider) {
  if (provider === 'google_ads') return googleAdsConnector;
  if (provider === 'meta_ads') return metaAdsConnector;
  throw new Error(`Unknown connector provider: ${provider}`);
}

/** Public (non-secret) provider metadata for API responses. */
export function providerMeta(provider) {
  const { validateLive, ...rest } = PROVIDERS[provider];
  return rest;
}
