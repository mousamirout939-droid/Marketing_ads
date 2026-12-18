import { ActivityLog } from '../models/ActivityLog.js';
import { logger } from '../utils/logger.js';

/**
 * Append an entry to the workspace audit trail. Logging must never break the
 * action being audited, so failures are swallowed and reported to the logger.
 */
export async function logActivity(workspaceId, actor, entry = {}) {
  if (!workspaceId) return null;
  try {
    return await ActivityLog.create({
      workspace: workspaceId,
      user: actor?._id,
      actorName: actor?.name || 'System',
      actorEmail: actor?.email || '',
      actorRole: actor?.role || 'system',
      action: entry.action || 'workspace.updated',
      entityType: entry.entityType || 'workspace',
      entityId: entry.entityId ? String(entry.entityId) : '',
      summary: String(entry.summary || entry.action || 'Activity recorded').slice(0, 400),
      meta: entry.meta || {},
      ip: entry.ip || '',
    });
  } catch (error) {
    logger.warn('activity.log_failed', { error: error.message, action: entry.action });
    return null;
  }
}

/** Convenience wrapper for controllers: pulls workspace, actor and client IP from the request. */
export function logRequestActivity(req, entry) {
  return logActivity(req.workspaceId, req.user, { ...entry, ip: req.ip || '' });
}
