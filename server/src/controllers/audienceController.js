import mongoose from 'mongoose';
import { Audience } from '../models/Audience.js';
import { Campaign } from '../models/Campaign.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logRequestActivity } from '../services/activityService.js';
import { notFound } from '../utils/ApiError.js';
import { getPagination, pagedResult } from '../utils/pagination.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const listAudiences = asyncHandler(async (req, res) => {
  const query = req.query;
  const { page, limit, skip } = getPagination(query);
  const filter = { workspace: req.workspaceId };
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { 'demographics.interests': rx }];
  }

  const [items, total, counts] = await Promise.all([
    Audience.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Audience.countDocuments(filter),
    Campaign.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)), audience: { $ne: null } } },
      { $group: { _id: '$audience', campaigns: { $sum: 1 }, spend: { $sum: '$spent' } } },
    ]),
  ]);
  const countsMap = new Map(counts.map((row) => [String(row._id), row]));
  const audiences = items.map((audience) => ({
    ...audience,
    campaignCount: countsMap.get(String(audience._id))?.campaigns || 0,
    campaignSpend: countsMap.get(String(audience._id))?.spend || 0,
  }));

  res.json({ success: true, ...pagedResult(audiences, total, { page, limit }) });
});

export const createAudience = asyncHandler(async (req, res) => {
  const audience = await Audience.create({ ...req.body, workspace: req.workspaceId, createdBy: req.user._id });
  await logRequestActivity(req, { action: 'audience.created', entityType: 'audience', entityId: audience._id, summary: `Created audience “${audience.name}”.` });
  res.status(201).json({ success: true, message: 'Audience created', audience });
});

export const updateAudience = asyncHandler(async (req, res) => {
  const audience = await Audience.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!audience) throw notFound('Audience not found');
  const currentDemographics = audience.demographics?.toObject ? audience.demographics.toObject() : audience.demographics || {};
  const demographics = { ...currentDemographics, ...(req.body.demographics || {}) };
  Object.assign(audience, req.body);
  audience.demographics = demographics;
  await audience.save();
  await logRequestActivity(req, { action: 'audience.updated', entityType: 'audience', entityId: audience._id, summary: `Updated audience “${audience.name}”.` });
  res.json({ success: true, message: 'Audience updated', audience });
});

export const deleteAudience = asyncHandler(async (req, res) => {
  const audience = await Audience.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId });
  if (!audience) throw notFound('Audience not found');
  await Campaign.updateMany({ audience: audience._id, workspace: req.workspaceId }, { $unset: { audience: 1 } });
  await logRequestActivity(req, { action: 'audience.deleted', entityType: 'audience', entityId: audience._id, summary: `Deleted audience “${audience.name}”.` });
  res.json({ success: true, message: 'Audience deleted and detached from campaigns' });
});
