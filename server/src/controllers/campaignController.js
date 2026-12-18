import mongoose from 'mongoose';
import { Campaign } from '../models/Campaign.js';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { Lead } from '../models/Lead.js';
import { Budget } from '../models/Budget.js';
import { Audience } from '../models/Audience.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notFound, badRequest } from '../utils/ApiError.js';
import { getPagination, pagedResult } from '../utils/pagination.js';
import { deriveMetrics } from '../utils/metrics.js';
import { syncCampaignBudget } from '../services/budgetService.js';
import { logRequestActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';

const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function buildFilter(workspaceId, query) {
  const filter = { workspace: workspaceId };
  if (query.status && query.status !== 'all') filter.status = query.status;
  if (query.channel && query.channel !== 'all') filter.channel = query.channel;
  if (query.audience) filter.audience = query.audience;
  if (query.assignedTo) filter.assignedTo = query.assignedTo;
  if (query.search) {
    const rx = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: rx }, { tags: rx }, { description: rx }];
  }
  if (query.from || query.to) {
    filter.startDate = {};
    if (query.from) filter.startDate.$gte = new Date(query.from);
    if (query.to) filter.startDate.$lte = new Date(query.to);
  }
  return filter;
}

async function attachPerformance(campaigns) {
  if (!campaigns.length) return campaigns;
  const ids = campaigns.map((c) => c._id);
  const rows = await CampaignMetric.aggregate([
    { $match: { campaign: { $in: ids } } },
    {
      $group: {
        _id: '$campaign',
        impressions: { $sum: '$impressions' },
        clicks: { $sum: '$clicks' },
        leads: { $sum: '$leads' },
        conversions: { $sum: '$conversions' },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
  ]);
  const byCampaign = new Map(rows.map((row) => [String(row._id), deriveMetrics(row)]));
  return campaigns.map((campaign) => {
    const metrics = byCampaign.get(String(campaign._id));
    return {
      ...campaign,
      performance: metrics || deriveMetrics({}),
      budgetUtilization:
        campaign.totalBudget > 0 ? Math.round(((metrics?.spend || 0) / campaign.totalBudget) * 1000) / 10 : 0,
      daysRemaining: Math.max(0, Math.ceil((new Date(campaign.endDate) - new Date()) / 86400000)),
    };
  });
}

export const listCampaigns = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.validatedQuery || req.query);
  const query = req.validatedQuery || req.query;
  const filter = buildFilter(req.workspaceId, query);
  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    name: { name: 1 },
    budget: { totalBudget: -1 },
    ending: { endDate: 1 },
  };
  const sort = sortMap[query.sort] || sortMap.newest;

  const [campaigns, total, statusCounts] = await Promise.all([
    Campaign.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate('audience', 'name estimatedSize')
      .populate('assignedTo', 'name avatarColor')
      .lean(),
    Campaign.countDocuments(filter),
    Campaign.aggregate([
      { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
  ]);

  const summary = { all: 0, active: 0, paused: 0, draft: 0, completed: 0 };
  statusCounts.forEach((row) => {
    summary[row._id] = row.count;
    summary.all += row.count;
  });

  res.json({
    success: true,
    ...pagedResult(await attachPerformance(campaigns), total, { page, limit }),
    summary,
    notice: 'Campaign performance is calculated from your MongoDB metrics. External ad platforms are not connected.',
  });
});

export const getCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, workspace: req.workspaceId })
    .populate('audience')
    .populate('assignedTo', 'name email avatarColor')
    .lean();
  if (!campaign) throw notFound('Campaign not found');
  const [performance] = await attachPerformance([campaign]);
  const daily = await CampaignMetric.aggregate([
    { $match: { campaign: campaign._id } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
        spend: { $sum: '$spend' },
        clicks: { $sum: '$clicks' },
        conversions: { $sum: '$conversions' },
        leads: { $sum: '$leads' },
        revenue: { $sum: '$revenue' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  const budget = await Budget.findOne({ workspace: req.workspaceId, campaign: campaign._id }).lean();
  res.json({ success: true, campaign: performance, daily, budget });
});

export const createCampaign = asyncHandler(async (req, res) => {
  const data = { ...req.body, workspace: req.workspaceId, createdBy: req.user._id };
  if (data.audience) {
    const audience = await Audience.countDocuments({ _id: data.audience, workspace: req.workspaceId });
    if (!audience) throw badRequest('Select an audience from your workspace');
  }
  if (data.assignedTo) {
    const member = await User.countDocuments({ _id: data.assignedTo, workspace: req.workspaceId, isActive: true });
    if (!member) throw badRequest('Select a team member from your workspace');
  }
  const campaign = await Campaign.create(data);
  await syncCampaignBudget(campaign._id, req.workspaceId);
  await createNotification({
    workspace: req.workspaceId,
    type: 'campaign',
    severity: 'success',
    title: `Campaign created: ${campaign.name}`,
    message: `${campaign.name} is set to ${campaign.status} with a $${campaign.totalBudget.toLocaleString()} budget.`,
    link: `/campaigns?campaign=${campaign._id}`,
    meta: { campaignId: campaign._id },
  });
  await logRequestActivity(req, { action: 'campaign.created', entityType: 'campaign', entityId: campaign._id, summary: `Created campaign “${campaign.name}” on ${campaign.channel} with a $${Number(campaign.totalBudget).toLocaleString()} budget.`, meta: { channel: campaign.channel, status: campaign.status, totalBudget: campaign.totalBudget } });
  res.status(201).json({ success: true, message: 'Campaign created', campaign });
});

export const updateCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!campaign) throw notFound('Campaign not found');

  if (req.body.startDate && req.body.endDate && new Date(req.body.endDate) < new Date(req.body.startDate)) {
    throw badRequest('End date must be after the start date');
  }
  if (req.body.startDate && !req.body.endDate && new Date(req.body.startDate) > campaign.endDate) {
    throw badRequest('End date must be after the start date');
  }
  if (req.body.audience) {
    const audience = await Audience.countDocuments({ _id: req.body.audience, workspace: req.workspaceId });
    if (!audience) throw badRequest('Select an audience from your workspace');
  }

  Object.assign(campaign, req.body);
  await campaign.save();
  await syncCampaignBudget(campaign._id, req.workspaceId);
  await createNotification({
    workspace: req.workspaceId,
    type: 'campaign',
    severity: 'info',
    title: `Campaign updated: ${campaign.name}`,
    message: `${campaign.name} details were saved. Status: ${campaign.status}.`,
    link: '/campaigns',
    meta: { campaignId: campaign._id },
  });
  await logRequestActivity(req, { action: 'campaign.updated', entityType: 'campaign', entityId: campaign._id, summary: `Updated campaign “${campaign.name}”.`, meta: { channel: campaign.channel, status: campaign.status, totalBudget: campaign.totalBudget } });
  res.json({ success: true, message: 'Campaign updated', campaign });
});

export const updateCampaignStatus = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!campaign) throw notFound('Campaign not found');
  campaign.status = req.body.status;
  await campaign.save();
  await createNotification({
    workspace: req.workspaceId,
    type: 'campaign',
    severity: campaign.status === 'active' ? 'success' : campaign.status === 'paused' ? 'warning' : 'info',
    title: `Campaign ${campaign.status}: ${campaign.name}`,
    message: `${campaign.name} is now ${campaign.status}.`,
    link: '/campaigns',
    meta: { campaignId: campaign._id },
  });
  await logRequestActivity(req, { action: 'campaign.status_changed', entityType: 'campaign', entityId: campaign._id, summary: `Changed “${campaign.name}” status to ${campaign.status}.`, meta: { status: campaign.status } });
  res.json({ success: true, message: `Campaign ${campaign.status}`, campaign });
});

export const deleteCampaign = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId });
  if (!campaign) throw notFound('Campaign not found');
  await Promise.all([
    CampaignMetric.deleteMany({ campaign: campaign._id, workspace: req.workspaceId }),
    Budget.deleteMany({ campaign: campaign._id, workspace: req.workspaceId }),
    Lead.updateMany({ campaign: campaign._id, workspace: req.workspaceId }, { $unset: { campaign: 1 } }),
  ]);
  await logRequestActivity(req, { action: 'campaign.deleted', entityType: 'campaign', entityId: campaign._id, summary: `Deleted campaign “${campaign.name}” and its metrics.`, meta: { channel: campaign.channel } });
  res.json({ success: true, message: 'Campaign and its metrics were deleted' });
});

export const compareCampaigns = asyncHandler(async (req, res) => {
  const ids = String(req.query.ids || '')
    .split(',')
    .filter((id) => /^[a-f\d]{24}$/i.test(id));
  if (ids.length < 2) throw badRequest('Select at least two campaigns to compare');
  if (ids.length > 4) throw badRequest('Compare up to four campaigns at once');
  const campaigns = await attachPerformance(
    await Campaign.find({ _id: { $in: ids }, workspace: req.workspaceId }).lean()
  );
  if (campaigns.length < 2) throw notFound('Campaigns not found');
  res.json({ success: true, campaigns });
});
