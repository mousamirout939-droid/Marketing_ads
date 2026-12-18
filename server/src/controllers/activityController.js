import { ActivityLog } from '../models/ActivityLog.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listActivity = asyncHandler(async (req, res) => {
  const { page, limit, search, action, entityType } = req.validatedQuery || req.query;
  const filter = { workspace: req.workspaceId };
  if (action) filter.action = { $regex: `^${escapeRegex(action)}` };
  if (entityType) filter.entityType = entityType;
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ summary: regex }, { actorName: regex }, { action: regex }];
  }

  const [items, total, actions, entityTypes] = await Promise.all([
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    ActivityLog.countDocuments(filter),
    ActivityLog.distinct('action', { workspace: req.workspaceId }),
    ActivityLog.distinct('entityType', { workspace: req.workspaceId }),
  ]);

  res.json({
    success: true,
    items: items.map((item) => ({
      id: item._id,
      action: item.action,
      entityType: item.entityType,
      entityId: item.entityId,
      summary: item.summary,
      meta: item.meta || {},
      actorName: item.actorName,
      actorEmail: item.actorEmail,
      actorRole: item.actorRole,
      ip: item.ip,
      createdAt: item.createdAt,
    })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / limit)),
    filters: { actions: actions.sort(), entityTypes: entityTypes.sort() },
  });
});
