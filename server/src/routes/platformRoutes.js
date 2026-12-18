import { Router } from 'express';
import { protect, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { SavedView } from '../models/SavedView.js';
import { WebhookDelivery } from '../models/WebhookDelivery.js';
import { Campaign } from '../models/Campaign.js';
import { Lead } from '../models/Lead.js';
import { User } from '../models/User.js';

export const platformRouter = Router();
platformRouter.use(protect);

platformRouter.get('/usage', asyncHandler(async (req, res) => {
  const [campaigns, leads, team] = await Promise.all([
    Campaign.countDocuments({ workspace: req.workspaceId }),
    Lead.countDocuments({ workspace: req.workspaceId }),
    User.countDocuments({ workspace: req.workspaceId }),
  ]);
  res.json({
    success: true,
    plan: 'Pro',
    usage: { campaigns, leads, teamMembers: team },
    limits: { campaigns: 1000, leads: 100000, teamMembers: 50 },
  });
}));

platformRouter.get('/views', asyncHandler(async (req, res) => {
  const items = await SavedView.find({ workspace: req.workspaceId, createdBy: req.user._id }).sort('-updatedAt').lean();
  res.json({ success: true, items });
}));

platformRouter.post('/views', asyncHandler(async (req, res) => {
  const item = await SavedView.create({
    workspace: req.workspaceId,
    createdBy: req.user._id,
    name: req.body.name,
    module: req.body.module,
    filters: req.body.filters || {},
  });
  res.status(201).json({ success: true, item });
}));

platformRouter.delete('/views/:id', asyncHandler(async (req, res) => {
  const item = await SavedView.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId, createdBy: req.user._id });
  if (!item) return res.status(404).json({ success: false, message: 'Saved view not found' });
  res.json({ success: true, message: 'Saved view deleted' });
}));

platformRouter.get('/webhooks', requireRole('admin'), asyncHandler(async (req, res) => {
  const items = await WebhookDelivery.find({ workspace: req.workspaceId }).sort('-createdAt').limit(100).lean();
  res.json({ success: true, items });
}));

platformRouter.post('/webhooks/test', requireRole('admin'), asyncHandler(async (req, res) => {
  if (!req.body.url) return res.status(422).json({ success: false, message: 'Webhook URL is required' });
  const delivery = await WebhookDelivery.create({
    workspace: req.workspaceId,
    url: req.body.url,
    event: 'orbit.test',
    payload: { ok: true, workspace: String(req.workspaceId), timestamp: new Date().toISOString() },
  });
  res.status(202).json({ success: true, delivery });
}));
