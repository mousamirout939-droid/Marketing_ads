import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { checkBudgetAlerts } from './budgetService.js';
import { processOutbox } from './emailService.js';
import { queueWeeklyDigest } from './digestService.js';
import { runAutoSyncs } from './integrationService.js';
import { logger } from '../utils/logger.js';
import { processWebhookQueue } from './webhookService.js';

/**
 * One scheduler pass:
 *  1. evaluate budget thresholds for every workspace (new alerts queue emails),
 *  2. on Mondays queue the weekly digest per owner/admin (deduped per ISO week),
 *  3. deliver everything that is queued.
 * Exposed as a function so tests and the admin "run now" endpoint can call it directly.
 */
export async function runScheduledJobs({ now = new Date(), forceDigest = false } = {}) {
  const summary = { workspaces: 0, alertsCreated: 0, digestsQueued: 0, syncsRun: 0, processed: 0, sent: 0, failed: 0, webhooksProcessed: 0, webhooksDelivered: 0, webhooksFailed: 0, errors: [] };
  const workspaceIds = await User.distinct('workspace', { role: 'owner', isActive: true });
  const isDigestDay = now.getUTCDay() === 1;

  for (const workspaceId of workspaceIds) {
    if (!workspaceId) continue;
    summary.workspaces += 1;
    try {
      if (forceDigest || isDigestDay) {
        const digest = await queueWeeklyDigest(workspaceId, { now });
        summary.digestsQueued += digest.queued;
      }
      const { created } = await checkBudgetAlerts(workspaceId);
      summary.alertsCreated += created.length;
    } catch (error) {
      summary.errors.push({ workspace: String(workspaceId), message: error.message });
      logger.error('scheduler.workspace_failed', { workspace: String(workspaceId), error: error.message });
    }
  }

  // Live connectors with autoSync enabled pull yesterday → today once per pass.
  try {
    const syncs = await runAutoSyncs();
    summary.syncsRun = syncs.length;
  } catch (error) {
    summary.errors.push({ workspace: 'auto-sync', message: error.message });
    logger.error('scheduler.autosync_failed', { error: error.message });
  }

  const delivered = await processOutbox({ limit: 50 });
  const webhooks = await processWebhookQueue({ limit: 50 });
  summary.webhooksProcessed = webhooks.processed;
  summary.webhooksDelivered = webhooks.delivered;
  summary.webhooksFailed = webhooks.failed;
  summary.processed = delivered.processed;
  summary.sent = delivered.sent;
  summary.failed = delivered.failed;
  return summary;
}

/**
 * Start the in-process scheduler. Not started when NODE_ENV=test or
 * SCHEDULER_ENABLED=false. Timers are unref'd so they never block shutdown.
 */
export function startScheduler() {
  if (env.nodeEnv === 'test' || !env.schedulerEnabled) {
    logger.info('scheduler.disabled', { environment: env.nodeEnv, enabled: env.schedulerEnabled });
    return null;
  }
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await runScheduledJobs();
      if (summary.alertsCreated || summary.digestsQueued || summary.processed || summary.errors.length) {
        logger.info('scheduler.tick', { ...summary, errors: summary.errors.length });
      }
    } catch (error) {
      logger.error('scheduler.tick_failed', { error: error.message });
    } finally {
      running = false;
    }
  };
  const intervalMs = Math.max(60_000, env.schedulerIntervalMs);
  const initial = setTimeout(tick, 4000);
  initial.unref?.();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  logger.info('scheduler.started', { intervalMs, digestDay: 'Monday 08:00 UTC window' });
  return {
    stop() {
      clearTimeout(initial);
      clearInterval(timer);
    },
    runNow: tick,
  };
}
