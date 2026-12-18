import { Notification } from '../models/Notification.js';
import { env } from '../config/env.js';

export async function createNotification(data) {
  if (data.dedupeKey) {
    const existing = await Notification.findOne({ dedupeKey: data.dedupeKey });
    if (existing) return existing;
  }
  const notification = await Notification.create(data);
  if (env.slackWebhookUrl) {
    try {
      await fetch(env.slackWebhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text: `Orbit: ${data.title} — ${data.message}` }),
        signal: AbortSignal.timeout(5000),
      });
    } catch {}
  }
  return notification;
}

export async function notifyAll(workspaceId, payload) {
  return createNotification({ workspace: workspaceId, ...payload });
}
