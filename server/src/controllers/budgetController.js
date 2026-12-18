import { Campaign } from '../models/Campaign.js';
import { Budget } from '../models/Budget.js';
import mongoose from 'mongoose';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { hydrateBudgets, checkBudgetAlerts } from '../services/budgetService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { notFound, badRequest } from '../utils/ApiError.js';
import { round } from '../utils/metrics.js';
import { logRequestActivity } from '../services/activityService.js';

export const listBudgets = asyncHandler(async (req, res) => {
  const budgets = await hydrateBudgets(req.workspaceId);
  const summary = {
    allocated: round(budgets.reduce((sum, b) => sum + b.amount, 0)),
    spent: round(budgets.reduce((sum, b) => sum + b.spent, 0)),
    remaining: round(budgets.reduce((sum, b) => sum + b.remaining, 0)),
    warning: budgets.filter((b) => b.status === 'warning').length,
    exceeded: budgets.filter((b) => b.status === 'exceeded').length,
  };
  summary.utilization = summary.allocated ? round((summary.spent / summary.allocated) * 100, 1) : 0;
  res.json({
    success: true,
    items: budgets,
    summary,
    notice: 'Spend is recalculated live from campaign metrics for each budget period.',
  });
});

export const createBudget = asyncHandler(async (req, res) => {
  const campaign = await Campaign.findOne({ _id: req.body.campaign, workspace: req.workspaceId });
  if (!campaign) throw badRequest('Select a campaign from your workspace');
  if (new Date(req.body.periodEnd) < new Date(req.body.periodStart)) {
    throw badRequest('Budget period end must be after the start');
  }
  const budget = await Budget.create({
    ...req.body,
    workspace: req.workspaceId,
  });
  await Campaign.updateOne({ _id: campaign._id }, { totalBudget: req.body.amount });
  await logRequestActivity(req, { action: 'budget.created', entityType: 'budget', entityId: budget._id, summary: `Created a $${Number(budget.amount).toLocaleString()} budget for “${campaign.name}”.`, meta: { campaignId: campaign._id, amount: budget.amount } });
  res.status(201).json({ success: true, message: 'Budget created', budget });
});

export const updateBudget = asyncHandler(async (req, res) => {
  const budget = await Budget.findOne({ _id: req.params.id, workspace: req.workspaceId });
  if (!budget) throw notFound('Budget not found');
  Object.assign(budget, req.body);
  if (budget.periodEnd < budget.periodStart) throw badRequest('Budget period end must be after the start');
  if (budget.isModified('amount')) budget.lastAlertLevel = 0;
  await budget.save();
  await Campaign.updateOne({ _id: budget.campaign }, { totalBudget: budget.amount });
  await logRequestActivity(req, { action: 'budget.updated', entityType: 'budget', entityId: budget._id, summary: `Updated budget to $${Number(budget.amount).toLocaleString()} (alert at ${budget.alertThreshold}%).`, meta: { amount: budget.amount, alertThreshold: budget.alertThreshold } });
  res.json({ success: true, message: 'Budget updated', budget });
});

export const deleteBudget = asyncHandler(async (req, res) => {
  const budget = await Budget.findOneAndDelete({ _id: req.params.id, workspace: req.workspaceId });
  if (!budget) throw notFound('Budget not found');
  await logRequestActivity(req, { action: 'budget.deleted', entityType: 'budget', entityId: budget._id, summary: 'Deleted a campaign budget.' });
  res.json({ success: true, message: 'Budget deleted' });
});

export const runBudgetAlerts = asyncHandler(async (req, res) => {
  const { budgets, created } = await checkBudgetAlerts(req.workspaceId);
  res.json({
    success: true,
    message: created.length ? `${created.length} budget alert${created.length === 1 ? '' : 's'} created` : 'All budgets are within their thresholds',
    created: created.length,
    budgets: budgets.map((b) => ({ id: b._id, campaign: b.campaign?.name, utilization: b.utilization, status: b.status })),
  });
});

export const getBudgetChart = asyncHandler(async (req, res) => {
  const rows = await CampaignMetric.aggregate([
    { $match: { workspace: new mongoose.Types.ObjectId(String(req.workspaceId)) } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$date' } },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
    { $sort: { _id: 1 } },
  ]);
  res.json({ success: true, series: rows.map((r) => ({ month: r._id, spend: round(r.spend), revenue: round(r.revenue) })) });
});
