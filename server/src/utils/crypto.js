import crypto from 'node:crypto';
import { env } from '../config/env.js';

/**
 * Envelope encryption for stored connector credentials.
 * AES-256-GCM with a key derived from INTEGRATION_ENCRYPTION_KEY (falling back
 * to JWT_SECRET in development). Ciphertext is stored as `v1.iv.tag.data` in
 * base64url. Secrets are never returned by the API — only masked hints.
 */
const VERSION = 'v1';

function key() {
  return crypto.createHash('sha256').update(`orbit-integrations:${env.integrationEncryptionKey}`).digest();
}

export function encryptJson(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const plaintext = Buffer.from(JSON.stringify(value ?? {}), 'utf8');
  const data = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join('.');
}

export function decryptJson(payload) {
  if (!payload || typeof payload !== 'string') return {};
  const [version, iv, tag, data] = payload.split('.');
  if (version !== VERSION || !iv || !tag || !data) throw new Error('Unsupported credential payload');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]);
  return JSON.parse(plaintext.toString('utf8'));
}

/** Show only the last four characters of a secret. */
export function maskSecret(value) {
  const text = String(value ?? '');
  if (!text) return '';
  if (text.length <= 4) return '••••';
  return `••••${text.slice(-4)}`;
}

/** Build a masked, non-reversible summary of stored credentials for the UI. */
export function summarizeCredentials(credentials = {}) {
  return Object.fromEntries(
    Object.entries(credentials).map(([name, value]) => [name, { present: Boolean(value), hint: maskSecret(value) }])
  );
}

export function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function randomToken(bytes = 24) {
  return crypto.randomBytes(bytes).toString('base64url');
}
