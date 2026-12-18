import { WebhookDelivery } from '../models/WebhookDelivery.js';
import { logger } from '../utils/logger.js';

export async function processWebhookQueue({ limit = 50 } = {}) {
  const items = await WebhookDelivery.find({ status: 'queued' }).sort({ createdAt: 1 }).limit(limit);
  let delivered = 0;
  let failed = 0;
  for (const item of items) {
    try {
      const response = await fetch(item.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': 'Orbit-Webhook/1.0' },
        body: JSON.stringify({ event: item.event, deliveredAt: new Date().toISOString(), data: item.payload }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error(`Webhook returned HTTP ${response.status}`);
      item.status = 'delivered';
      item.attempts += 1;
      item.lastError = '';
      delivered += 1;
    } catch (error) {
      item.status = item.attempts >= 4 ? 'failed' : 'queued';
      item.attempts += 1;
      item.lastError = error.message;
      failed += 1;
      logger.error('webhook.delivery_failed', { id: String(item._id), event: item.event, error: error.message });
    }
    await item.save();
  }
  return { processed: items.length, delivered, failed };
}
