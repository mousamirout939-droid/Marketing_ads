import { getCampaignPerformance, getChannelBreakdown, getTotals } from './analyticsService.js';
import { hydrateBudgets } from './budgetService.js';
import { Lead } from '../models/Lead.js';
import { round } from '../utils/metrics.js';

/**
 * Rule-based marketing diagnostics. Every recommendation is derived from the
 * workspace's own MongoDB metrics — no external ad platform calls are made.
 */
export async function generateInsights(workspaceId, range) {
  const [campaigns, channels, totals, budgets, newLeadCount] = await Promise.all([
    getCampaignPerformance(workspaceId, range.start, range.end),
    getChannelBreakdown(workspaceId, range.start, range.end),
    getTotals(workspaceId, range.start, range.end),
    hydrateBudgets(workspaceId),
    Lead.countDocuments({ workspace: workspaceId, status: 'new' }),
  ]);

  const insights = [];
  const spenders = campaigns.filter((c) => c.metrics.spend > 0);
  const avgCpa = spenders.length
    ? spenders.reduce((sum, c) => sum + c.metrics.cpa, 0) / spenders.filter((c) => c.metrics.cpa > 0).length || 0
    : 0;

  spenders.forEach((campaign) => {
    const m = campaign.metrics;
    if (m.spend >= 100 && m.cpa > 0 && m.cpa > Math.max(avgCpa * 1.6, 45)) {
      insights.push({
        id: `cpa-${campaign._id}`,
        severity: 'critical',
        type: 'performance',
        title: `Cut acquisition cost on ${campaign.name}`,
        description: `CPA is $${m.cpa.toFixed(2)} — about ${Math.round((m.cpa / Math.max(avgCpa, 1)) * 100)}% of your account average. It has spent $${m.spend.toFixed(0)} for ${m.conversions} conversions.`,
        recommendation: `Tighten ${campaign.channel} targeting, refresh the ad creative, or shift 20% of this budget to a lower-CPA campaign.`,
        campaignId: campaign._id,
        campaignName: campaign.name,
        channel: campaign.channel,
        metricLabel: 'CPA',
        metricValue: `$${m.cpa.toFixed(2)}`,
        impact: round(m.spend * 0.2),
      });
    }
    if (m.impressions >= 5000 && m.ctr < 1) {
      insights.push({
        id: `ctr-${campaign._id}`,
        severity: 'warning',
        type: 'creative',
        title: `Low click-through rate on ${campaign.name}`,
        description: `${m.impressions.toLocaleString()} impressions produced a ${m.ctr}% CTR, below the 1% healthy floor on ${campaign.channel}.`,
        recommendation: 'Test a sharper headline and a more specific value proposition. Rotate in a new creative before increasing spend.',
        campaignId: campaign._id,
        campaignName: campaign.name,
        channel: campaign.channel,
        metricLabel: 'CTR',
        metricValue: `${m.ctr}%`,
        impact: 0,
      });
    }
    if (m.roi > 150 && m.spend > 0) {
      insights.push({
        id: `roi-${campaign._id}`,
        severity: 'opportunity',
        type: 'scale',
        title: `Scale ${campaign.name}`,
        description: `This campaign returns ${m.roi}% ROI ($${m.profit.toFixed(0)} profit) and converts at ${m.conversionRate}%.`,
        recommendation: 'Increase the daily budget by 15–25% while ROI stays above 100%, and reuse its best-performing audience in lookalikes.',
        campaignId: campaign._id,
        campaignName: campaign.name,
        channel: campaign.channel,
        metricLabel: 'ROI',
        metricValue: `${m.roi}%`,
        impact: round(m.profit * 0.2),
      });
    }
  });

  budgets.forEach((budget) => {
    if (budget.status === 'exceeded') {
      insights.push({
        id: `budget-over-${budget._id}`,
        severity: 'critical',
        type: 'budget',
        title: `${budget.campaign?.name || 'Campaign'} is over budget`,
        description: `$${budget.spent.toFixed(0)} spent against a $${budget.amount.toFixed(0)} allocation for ${budget.periodLabel}.`,
        recommendation: 'Pause the campaign or approve a top-up. At the current pace the period will close at $' + budget.projectedSpend.toFixed(0) + '.',
        campaignId: budget.campaign?._id,
        campaignName: budget.campaign?.name,
        channel: budget.campaign?.channel,
        metricLabel: 'Utilization',
        metricValue: `${budget.utilization}%`,
        impact: budget.projectedOverrun,
      });
    } else if (budget.status === 'warning') {
      insights.push({
        id: `budget-warn-${budget._id}`,
        severity: 'warning',
        type: 'budget',
        title: `Budget pacing alert: ${budget.campaign?.name || 'Campaign'}`,
        description: `${budget.utilization}% of the budget is used with ${budget.daysRemaining} days left. Projected close: $${budget.projectedSpend.toFixed(0)}.`,
        recommendation: 'Reduce the daily bid or reallocate from a lower-performing campaign to protect the plan.',
        campaignId: budget.campaign?._id,
        campaignName: budget.campaign?.name,
        channel: budget.campaign?.channel,
        metricLabel: 'Pace',
        metricValue: `${budget.utilization}%`,
        impact: budget.projectedOverrun,
      });
    }
  });

  const negativeChannel = channels.find((c) => c.spend >= 300 && c.roi < 0);
  if (negativeChannel) {
    insights.push({
      id: `channel-${negativeChannel.channel}`,
      severity: 'warning',
      type: 'channel',
      title: `${negativeChannel.fullLabel} is losing money`,
      description: `Spend of $${negativeChannel.spend.toFixed(0)} returned $${negativeChannel.revenue.toFixed(0)} in tracked revenue (ROI ${negativeChannel.roi}%).`,
      recommendation: `Reallocate 25% of ${negativeChannel.fullLabel} budget to your best ROI channel and re-test a focused audience next month.`,
      channel: negativeChannel.channel,
      metricLabel: 'ROI',
      metricValue: `${negativeChannel.roi}%`,
      impact: round(negativeChannel.spend * 0.25),
    });
  }

  if (newLeadCount > 0) {
    const stale = await Lead.countDocuments({
      workspace: workspaceId,
      status: 'new',
      createdAt: { $lt: new Date(Date.now() - 48 * 60 * 60 * 1000) },
    });
    if (stale > 0) {
      insights.push({
        id: 'lead-followup',
        severity: 'warning',
        type: 'pipeline',
        title: `${stale} lead${stale === 1 ? '' : 's'} waiting for first contact`,
        description: `${newLeadCount} new leads are unassigned or untouched. Response within 48 hours sharply improves qualification rates.`,
        recommendation: 'Assign owners in Lead Management and send the first follow-up today.',
        metricLabel: 'Stale leads',
        metricValue: String(stale),
        impact: 0,
      });
    }
  }

  if (totals.roi >= 100 && spenders.length) {
    insights.push({
      id: 'account-health',
      severity: 'positive',
      type: 'account',
      title: 'Account is running profitably',
      description: `Blended ROI is ${totals.roi}% with $${totals.profit.toFixed(0)} profit across $${totals.spend.toFixed(0)} spend.`,
      recommendation: 'Lock in the winning mix, then test one new channel with 10% of total budget.',
      metricLabel: 'ROI',
      metricValue: `${totals.roi}%`,
      impact: 0,
    });
  }

  const severityWeight = { critical: 20, warning: 8, opportunity: -3, positive: -6 };
  const penalty = insights.reduce((sum, insight) => sum + (severityWeight[insight.severity] || 0), 0);
  const healthScore = Math.max(25, Math.min(98, 88 - penalty));

  return {
    generatedAt: new Date(),
    range: { start: range.start, end: range.end },
    healthScore,
    summary: {
      critical: insights.filter((i) => i.severity === 'critical').length,
      warnings: insights.filter((i) => i.severity === 'warning').length,
      opportunities: insights.filter((i) => i.severity === 'opportunity').length,
      positive: insights.filter((i) => i.severity === 'positive').length,
      totalPotential: round(
        insights.filter((i) => i.severity === 'critical' || i.severity === 'warning').reduce((sum, i) => sum + (i.impact || 0), 0)
      ),
    },
    insights: insights.sort((a, b) => (severityWeight[b.severity] || 0) - (severityWeight[a.severity] || 0)),
    dataSource: 'Demo analytics generated inside Orbit. No external ad platform is connected.',
  };
}
