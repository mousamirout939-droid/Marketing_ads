import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd,
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/orbit_marketing',
  jwtSecret: process.env.JWT_SECRET || 'orbit-development-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieName: process.env.AUTH_COOKIE_NAME || 'orbit_token',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  appUrl: process.env.APP_URL || process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  demoMode: process.env.DEMO_MODE !== 'false',
  seedOnRegister: process.env.NODE_ENV !== 'test' && process.env.SEED_ON_REGISTER !== 'false',
  // Connector credentials are encrypted at rest with a key derived from this value.
  integrationEncryptionKey: process.env.INTEGRATION_ENCRYPTION_KEY || process.env.JWT_SECRET || 'orbit-development-secret-change-me',
  // Sandbox connectors generate clearly labelled synthetic rows instead of calling ad APIs.
  allowConnectorSandbox: process.env.ALLOW_CONNECTOR_SANDBOX !== 'false',
  // Structured logging: 'json' (one object per line) or 'pretty'.
  logFormat: process.env.LOG_FORMAT || (isProd ? 'json' : 'pretty'),
  logLevel: process.env.LOG_LEVEL || 'info',
  // Background scheduler for weekly digests, budget-alert emails and the outbox.
  schedulerEnabled: process.env.SCHEDULER_ENABLED !== 'false',
  schedulerIntervalMs: Number(process.env.SCHEDULER_INTERVAL_MS || 15 * 60 * 1000),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || process.env.SMTP_USER || 'Orbit <no-reply@orbit.local>',
  },
  slackWebhookUrl: process.env.SLACK_WEBHOOK_URL || '',
  integrations: {
    googleAds: Boolean(process.env.GOOGLE_ADS_DEVELOPER_TOKEN),
    metaAds: Boolean(process.env.META_ADS_ACCESS_TOKEN),
    googleAdsOAuthClientId: process.env.GOOGLE_ADS_OAUTH_CLIENT_ID || '',
    googleAdsOAuthClientSecret: process.env.GOOGLE_ADS_OAUTH_CLIENT_SECRET || '',
    googleAdsRedirectUri: process.env.GOOGLE_ADS_REDIRECT_URI || '',
    metaAdsAppId: process.env.META_ADS_APP_ID || '',
    metaAdsAppSecret: process.env.META_ADS_APP_SECRET || '',
    metaAdsRedirectUri: process.env.META_ADS_REDIRECT_URI || '',
  },
};

if (isProd && env.jwtSecret === 'orbit-development-secret-change-me') {
  throw new Error('JWT_SECRET must be configured when NODE_ENV=production');
}
