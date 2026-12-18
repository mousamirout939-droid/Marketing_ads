import { Budget } from '../models/Budget.js';
import { Campaign } from '../models/Campaign.js';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { createNotification } from './notificationService.js';
import { queueBudgetAlertEmail } from './emailService.js';
import { round } from '../utils/metrics.js';

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

/** Compute live spend for each budget from daily metrics inside its period. */
export async function hydrateBudgets(workspaceId) {
  const budgets = await Budget.find({ workspace: workspaceId })
    .populate('campaign', 'name channel status totalBudget startDate endDate')
    .sort({ periodEnd: 1 })
    .lean();

  if (!budgets.length) return [];

  const now = new Date();
  return Promise.all(budgets.map(async (budget) => {
    const periodSpend = await CampaignMetric.aggregate([
      {
        $match: {
          workspace: budget.workspace,
          campaign: budget.campaign?._id,
          date: { $gte: budget.periodStart, $lte: budget.periodEnd },
        },
      },
      { $group: { _id: null, spend: { $sum: '$spend' }, revenue: { $sum: '$revenue' }, conversions: { $sum: '$conversions' } } },
    ]);
    const spend = round(periodSpend[0]?.spend || 0);
    const amount = budget.amount || 0;
    const utilization = amount > 0 ? round((spend / amount) * 100, 1) : 0;
    const periodStart = new Date(budget.periodStart);
    const periodEnd = new Date(budget.periodEnd);
    const totalDays = Math.max(1, Math.ceil((periodEnd - periodStart) / 86400000));
    const elapsedDays = Math.max(0, Math.min(totalDays, Math.ceil((now - periodStart) / 86400000)));
    const remainingDays = Math.max(0, Math.ceil((periodEnd - now) / 86400000));
    const projectedSpend = elapsedDays > 0 ? round((spend / elapsedDays) * totalDays) : spend;
    const status = utilization >= 100 ? 'exceeded' : utilization >= budget.alertThreshold ? 'warning' : 'healthy';

    return {
      ...budget,
      spent: spend,
      remaining: round(Math.max(0, amount - spend)),
      utilization,
      status,
      daysRemaining: remainingDays,
      dailyPace: round(spend / Math.max(1, elapsedDays)),
      projectedSpend,
      projectedOverrun: round(Math.max(0, projectedSpend - amount)),
      periodLabel: `${dayKey(periodStart)} → ${dayKey(periodEnd)}`,
    };
  }));
}

/**
 * Create deduplicated alerts when a budget crosses its threshold or is exhausted.
 * Called by dashboard, budget, and insight reads so alerts stay automatic.
 */
export async function checkBudgetAlerts(workspaceId) {
  const budgets = await hydrateBudgets(workspaceId);
  const created = [];

  for (const budget of budgets) {
    if (!budget.campaign) continue;
    const level = budget.utilization >= 100 ? 100 : budget.utilization >= budget.alertThreshold ? 80 : 0;
    if (level === 0 || level <= budget.lastAlertLevel) continue;

    const isExceeded = level === 100;
    const notification = await createNotification({
      workspace: workspaceId,
      type: 'budget_alert',
      severity: isExceeded ? 'critical' : 'warning',
      title: isExceeded ? `Budget exhausted: ${budget.campaign.name}` : `Budget alert: ${budget.campaign.name}`,
      message: isExceeded
        ? `${budget.campaign.name} has spent $${budget.spent.toLocaleString()} of its $${budget.amount.toLocaleString()} budget. Pause or top up to stay on plan.`
        : `${budget.campaign.name} has used ${budget.utilization}% of its $${budget.amount.toLocaleString()} budget.`,
      link: '/budgets',
      meta: { budgetId: budget._id, campaignId: budget.campaign._id, utilization: budget.utilization },
      dedupeKey: `budget:${budget._id}:${level}:${dayKey(budget.periodStart)}`,
    });
    await Budget.updateOne({ _id: budget._id }, { lastAlertLevel: level });
    // Email owners/admins through the outbox; deduped per notification + recipient.
    if (notification.createdAt && notification.createdAt.getTime() > Date.now() - 5000) {
      await queueBudgetAlertEmail(workspaceId, notification);
    }
    created.push(notification);
  }

  return { budgets, created };
}

export async function syncCampaignBudget(campaignId, workspaceId) {
  const campaign = await Campaign.findOne({ _id: campaignId, workspace: workspaceId }).lean();
  if (!campaign) return null;
  const existing = await Budget.findOne({ workspace: workspaceId, campaign: campaignId }).sort({ periodStart: -1 });
  if (existing) {
    existing.amount = campaign.totalBudget;
    existing.periodStart = campaign.startDate;
    existing.periodEnd = campaign.endDate;
    existing.lastAlertLevel = 0;
    await existing.save();
    return existing;
  }
  return Budget.create({
    workspace: workspaceId,
    campaign: campaignId,
    amount: campaign.totalBudget,
    periodStart: campaign.startDate,
    periodEnd: campaign.endDate,
    alertThreshold: 80,
  });
}
