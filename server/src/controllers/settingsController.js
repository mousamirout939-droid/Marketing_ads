import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Campaign } from '../models/Campaign.js';
import { Lead } from '../models/Lead.js';
import { Audience } from '../models/Audience.js';
import { TeamMember } from '../models/TeamMember.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logRequestActivity } from '../services/activityService.js';
import { env } from '../config/env.js';

export const getSettings = asyncHandler(async (req, res) => {
  const [user, teamCount, counts] = await Promise.all([
    User.findById(req.user._id),
    TeamMember.countDocuments({ workspace: req.workspaceId }),
    Promise.all([
      Campaign.countDocuments({ workspace: req.workspaceId }),
      Lead.countDocuments({ workspace: req.workspaceId }),
      Audience.countDocuments({ workspace: req.workspaceId }),
    ]),
  ]);
  res.json({
    success: true,
    user,
    workspace: {
      id: req.workspaceId,
      company: user.company,
      role: user.role,
      teamCount,
      counts: { campaigns: counts[0], leads: counts[1], audiences: counts[2] },
    },
    integrations: [
      { id: 'google_ads', name: 'Google Ads', connected: env.integrations.googleAds, mode: 'demo', description: 'OAuth and sync scaffolding is ready. Metrics shown in Orbit are demo records.' },
      { id: 'meta_ads', name: 'Meta Ads', connected: env.integrations.metaAds, mode: 'demo', description: 'Facebook and Instagram sync is prepared but not connected in this demo.' },
      { id: 'email', name: 'Email provider', connected: false, mode: 'demo', description: 'Transactional email is disabled. Password reset links are returned in demo mode.' },
    ],
    demoMode: env.demoMode,
    security: {
      lastLoginAt: user.lastLoginAt,
      passwordUpdatedAt: user.updatedAt,
      session: 'JWT plus rotating refresh session',
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
    },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user._id, req.body, { new: true, runValidators: true });
  await logRequestActivity(req, { action: 'settings.profile_updated', entityType: 'settings', summary: 'Updated profile details.' });
  res.json({ success: true, message: 'Profile saved', user });
});

export const updateCompany = asyncHandler(async (req, res) => {
  if (!['owner', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Only owners and admins can update company details' });
  }
  const user = await User.findByIdAndUpdate(req.user._id, { company: req.body.company }, { new: true });
  await logRequestActivity(req, { action: 'settings.company_updated', entityType: 'settings', summary: `Changed workspace company name to “${req.body.company}”.` });
  res.json({ success: true, message: 'Company updated', user });
});

export const updatePreferences = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.theme) updates.theme = req.body.theme;
  if (typeof req.body.emailAlerts === 'boolean') updates['preferences.emailAlerts'] = req.body.emailAlerts;
  const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true });
  await logRequestActivity(req, { action: 'settings.preferences_updated', entityType: 'settings', summary: 'Updated workspace preferences.', meta: updates });
  res.json({ success: true, message: 'Preferences saved', user });
});

export const getWorkspaceHealth = asyncHandler(async (req, res) => {
  const [campaigns, leads] = await Promise.all([
    Campaign.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Lead.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);
  res.json({ success: true, campaigns, leads });
});
