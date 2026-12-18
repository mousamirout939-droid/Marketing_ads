import { Notification } from '../models/Notification.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getPagination, pagedResult } from '../utils/pagination.js';
import { notFound } from '../utils/ApiError.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, { limit: 20 });
  const filter = { workspace: req.workspaceId };
  if (req.query.type && req.query.type !== 'all') filter.type = req.query.type;
  if (req.query.unread === 'true') filter.readBy = { $ne: req.user._id };

  const [items, total, unread, byType] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ workspace: req.workspaceId, readBy: { $ne: req.user._id } }),
    Notification.aggregate([
      { $match: { workspace: req.workspaceId, readBy: { $ne: req.user._id } } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]),
  ]);

  res.json({
    success: true,
    ...pagedResult(
      items.map((n) => ({ ...n, isRead: (n.readBy || []).some((id) => String(id) === String(req.user._id)) })),
      total,
      { page, limit }
    ),
    unread,
    unreadByType: Object.fromEntries(byType.map((row) => [row._id, row.count])),
  });
});

export const markRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, workspace: req.workspaceId },
    { $addToSet: { readBy: req.user._id } },
    { new: true }
  );
  if (!notification) throw notFound('Notification not found');
  res.json({ success: true, message: 'Marked as read', notification });
});

export const markAllRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ workspace: req.workspaceId }, { $addToSet: { readBy: req.user._id } });
  res.json({ success: true, message: 'All notifications marked as read' });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId });
  if (!notification) throw notFound('Notification not found');
  res.json({ success: true, message: 'Notification deleted' });
});
