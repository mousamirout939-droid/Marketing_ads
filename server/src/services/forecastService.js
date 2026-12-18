import mongoose from 'mongoose';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { Campaign } from '../models/Campaign.js';
import { CHANNELS, CHANNEL_IDS } from '../utils/constants.js';
import { addDays, dayKey, startOfUTCDay } from '../utils/dates.js';
import { deriveMetrics, round } from '../utils/metrics.js';
import { badRequest } from '../utils/ApiError.js';
import { syncCampaignBudget } from './budgetService.js';
import { createNotification } from './notificationService.js';
import { logActivity } from './activityService.js';
import { getChannelBreakdown } from './analyticsService.js';

/**
 * Spend-to-revenue elasticity used by the budget simulator. 0.85 means a 10%
 * budget increase is expected to return roughly 8.5% more revenue (diminishing
 * returns); a 10% cut costs roughly 8.5% of revenue.
 */
export const FORECAST_ELASTICITY = 0.85;
const Z_80 = 1.2816;
const channelMap = Object.fromEntries(CHANNELS.map((c) => [c.id, c]));
const fmtMoney = (v) => `$${Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

/* ------------------------------------------------------------------ */
/* Linear trend + confidence band                                      */
/* ------------------------------------------------------------------ */

/** Ordinary least squares on y[0..n-1]; returns slope, intercept, residual sigma and Sxx. */
export function fitLinear(values) {
  const n = values.length;
  if (n < 2) return { n, slope: 0, intercept: values[0] || 0, sigma: 0, meanX: 0, sxx: 1, meanY: values[0] || 0 };
  const meanX = (n - 1) / 2;
  const meanY = values.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i += 1) {
    sxy += (i - meanX) * (values[i] - meanY);
    sxx += (i - meanX) ** 2;
  }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  for (let i = 0; i < n; i += 1) {
    const residual = values[i] - (intercept + slope * i);
    sse += residual * residual;
  }
  const sigma = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  return { n, slope, intercept, sigma, meanX, sxx: sxx || 1, meanY };
}

/** Forecast `horizon` future points (indexes n..n+horizon-1) with an 80% prediction band. */
export function projectSeries(values, horizon) {
  const fit = fitLinear(values);
  const out = [];
  for (let h = 1; h <= horizon; h += 1) {
    const x = fit.n - 1 + h;
    const point = Math.max(0, fit.intercept + fit.slope * x);
    const se = fit.sigma * Math.sqrt(1 + 1 / fit.n + (x - fit.meanX) ** 2 / (fit.n > 1 ? fit.sxx : 1));
    out.push({ value: round(point), lower: round(Math.max(0, point - Z_80 * se)), upper: round(point + Z_80 * se) });
  }
  const monthlyChangePct = fit.meanY > 0 ? round(((fit.slope * 30) / fit.meanY) * 100, 1) : 0;
  return {
    points: out,
    slopePerDay: round(fit.slope),
    trend: {
      direction: fit.slope > 0.001 ? 'up' : fit.slope < -0.001 ? 'down' : 'flat',
      monthlyChangePct,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Forecast                                                            */
/* ------------------------------------------------------------------ */

async function loadDailyRows(workspaceId, start, endExclusive) {
  return CampaignMetric.aggregate([
    { $match: { workspace: new mongoose.Types.ObjectId(String(workspaceId)), date: { $gte: start, $lt: endExclusive } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
        impressions: { $sum: '$impressions' },
        clicks: { $sum: '$clicks' },
        leads: { $sum: '$leads' },
        conversions: { $sum: '$conversions' },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
  ]);
}

/**
 * Project revenue, spend, leads and conversions for the next `horizon` days
 * from a trailing window of complete days. Today's partial day is excluded so a
 * half-finished day never drags the trend line down.
 */
export async function getForecast(workspaceId, { lookback = 30, horizon = 30 } = {}) {
  const today = startOfUTCDay(new Date());
  const start = addDays(today, -lookback);
  const rows = await loadDailyRows(workspaceId, start, today);
  const byDay = new Map(rows.map((r) => [r._id, r]));

  const days = [];
  for (let i = 0; i < lookback; i += 1) {
    const date = addDays(start, i);
    const raw = byDay.get(dayKey(date)) || {};
    days.push({ date: dayKey(date), ...deriveMetrics(raw) });
  }
  const hasData = rows.some((r) => (r.spend || 0) + (r.revenue || 0) + (r.leads || 0) + (r.clicks || 0) > 0);

  const spendFit = projectSeries(days.map((d) => d.spend), horizon);
  const revenueFit = projectSeries(days.map((d) => d.revenue), horizon);
  const leadsFit = projectSeries(days.map((d) => d.leads), horizon);
  const conversionsFit = projectSeries(days.map((d) => d.conversions), horizon);

  const daily = [];
  days.forEach((d, index) => {
    const last = index === days.length - 1;
    daily.push({
      date: d.date,
      kind: 'actual',
      revenue: d.revenue,
      spend: d.spend,
      leads: d.leads,
      conversions: d.conversions,
      // Anchor the forecast lines to the last actual point so the chart connects.
      forecastRevenue: last ? d.revenue : null,
      revenueLower: last ? d.revenue : null,
      revenueUpper: last ? d.revenue : null,
      forecastSpend: last ? d.spend : null,
      forecastLeads: last ? d.leads : null,
    });
  });
  for (let h = 0; h < horizon; h += 1) {
    daily.push({
      date: dayKey(addDays(today, h)),
      kind: 'forecast',
      revenue: null,
      spend: null,
      leads: null,
      conversions: null,
      forecastRevenue: revenueFit.points[h].value,
      revenueLower: revenueFit.points[h].lower,
      revenueUpper: revenueFit.points[h].upper,
      forecastSpend: spendFit.points[h].value,
      forecastLeads: leadsFit.points[h].value,
    });
  }

  const actualRaw = days.reduce(
    (acc, d) => {
      acc.impressions += d.impressions;
      acc.clicks += d.clicks;
      acc.leads += d.leads;
      acc.conversions += d.conversions;
      acc.spend += d.spend;
      acc.revenue += d.revenue;
      return acc;
    },
    { impressions: 0, clicks: 0, leads: 0, conversions: 0, spend: 0, revenue: 0 }
  );
  const actual = deriveMetrics(actualRaw);

  const sum = (list, key) => round(list.reduce((total, p) => total + p[key], 0));
  const projectedRaw = {
    spend: sum(spendFit.points, 'value'),
    revenue: sum(revenueFit.points, 'value'),
    leads: sum(leadsFit.points, 'value'),
    conversions: sum(conversionsFit.points, 'value'),
  };
  const projected = {
    ...deriveMetrics(projectedRaw),
    revenueLow: sum(revenueFit.points, 'lower'),
    revenueHigh: sum(revenueFit.points, 'upper'),
    spendLow: sum(spendFit.points, 'lower'),
    spendHigh: sum(spendFit.points, 'upper'),
  };

  return {
    generatedAt: new Date().toISOString(),
    hasData,
    lookbackDays: lookback,
    horizonDays: horizon,
    period: {
      historyStart: dayKey(start),
      historyEnd: dayKey(addDays(today, -1)),
      forecastStart: dayKey(today),
      forecastEnd: dayKey(addDays(today, horizon - 1)),
    },
    method: `Ordinary least-squares trend over ${lookback} complete days of daily totals with an 80% confidence band that widens with distance from today (${dayKey(today)}).`,
    caveat: 'Forecasts extrapolate recent history; they do not know about seasonality, competitor moves or future budget changes. Use the simulator to test budget decisions.',
    actual: { ...actual, days: lookback },
    projected,
    delta: {
      revenue: actual.revenue > 0 ? round(((projected.revenue - actual.revenue) / actual.revenue) * 100, 1) : 0,
      spend: actual.spend > 0 ? round(((projected.spend - actual.spend) / actual.spend) * 100, 1) : 0,
      leads: actual.leads > 0 ? round(((projected.leads - actual.leads) / actual.leads) * 100, 1) : 0,
    },
    trends: {
      spend: { direction: spendFit.trend.direction, monthlyChangePct: spendFit.trend.monthlyChangePct },
      revenue: { direction: revenueFit.trend.direction, monthlyChangePct: revenueFit.trend.monthlyChangePct },
      leads: { direction: leadsFit.trend.direction, monthlyChangePct: leadsFit.trend.monthlyChangePct },
    },
    daily,
  };
}

/* ------------------------------------------------------------------ */
/* Budget-shift simulator                                              */
/* ------------------------------------------------------------------ */

export function normalizeShifts(shifts = []) {
  if (!Array.isArray(shifts)) throw badRequest('Shifts must be a list');
  if (shifts.length > 10) throw badRequest('Simulate at most 10 shifts at once');
  const details = [];
  const normalized = shifts.map((shift, index) => {
    const from = String(shift?.from || '');
    const to = String(shift?.to || '');
    const amount = round(Number(shift?.amount), 2);
    if (!CHANNEL_IDS.includes(from)) details.push({ field: `shifts.${index}.from`, message: 'Choose a source channel' });
    if (!CHANNEL_IDS.includes(to)) details.push({ field: `shifts.${index}.to`, message: 'Choose a destination channel' });
    if (from && from === to) details.push({ field: `shifts.${index}.to`, message: 'Source and destination channels must be different' });
    if (!Number.isFinite(amount) || amount <= 0) details.push({ field: `shifts.${index}.amount`, message: 'Enter an amount greater than zero' });
    return { from, to, amount };
  });
  if (details.length) throw badRequest('Check the budget shifts and try again', details);
  return normalized;
}

/** Trailing per-channel budget, spend and results used as the simulator baseline. */
async function loadChannelState(workspaceId, lookback = 30) {
  const today = startOfUTCDay(new Date());
  const start = addDays(today, -(lookback - 1));
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 23, 59, 59, 999));
  const [breakdown, campaigns] = await Promise.all([
    getChannelBreakdown(workspaceId, start, end),
    Campaign.find({ workspace: workspaceId }).select('channel totalBudget').lean(),
  ]);
  const budgetByChannel = new Map();
  for (const campaign of campaigns) {
    budgetByChannel.set(campaign.channel, (budgetByChannel.get(campaign.channel) || 0) + (campaign.totalBudget || 0));
  }
  const channels = CHANNELS.map((meta) => {
    const row = breakdown.find((item) => item.channel === meta.id) || {};
    return {
      channel: meta.id,
      label: meta.short,
      fullLabel: meta.label,
      color: meta.color,
      budget: round(budgetByChannel.get(meta.id) || 0),
      spend: round(row.spend || 0),
      revenue: round(row.revenue || 0),
      leads: Number(row.leads || 0),
      conversions: Number(row.conversions || 0),
    };
  });
  return { channels, period: { start: dayKey(start), end: dayKey(today) } };
}

function summarizeChannels(channels, baselineByChannel) {
  const totals = channels.reduce(
    (acc, c) => {
      const base = baselineByChannel.get(c.channel);
      acc.budget += c.budget;
      acc.spend += c.spend;
      acc.revenue += c.revenue;
      acc.leads += c.leads;
      acc.conversions += c.conversions;
      if (base) {
        acc.baselineBudget += base.budget;
        acc.baseSpend += base.spend;
        acc.baseRevenue += base.revenue;
        acc.baseLeads += base.leads;
      }
      return acc;
    },
    { budget: 0, spend: 0, revenue: 0, leads: 0, conversions: 0, baselineBudget: 0, baseSpend: 0, baseRevenue: 0, baseLeads: 0 }
  );
  return {
    budget: round(totals.budget),
    spend: round(totals.spend),
    revenue: round(totals.revenue),
    leads: round(totals.leads, 1),
    conversions: round(totals.conversions, 1),
    ...deriveMetrics({ ...totals, spend: totals.spend, revenue: totals.revenue, leads: totals.leads, conversions: totals.conversions }),
  };
}

/**
 * Pure planning step shared by the simulator and the apply endpoint.
 * Shifts are applied in order; an amount is capped at the source channel's
 * remaining budget and the effective amount is reported in `applied`.
 */
export function planShifts(baseChannels, shifts) {
  // Keep the untouched baseline separate: `state` is mutated as shifts are applied.
  const baseById = new Map(baseChannels.map((c) => [c.channel, c]));
  const state = baseChannels.map((c) => ({ ...c }));
  const byId = new Map(state.map((c) => [c.channel, c]));
  const issues = [];
  const applied = [];

  for (const [index, shift] of shifts.entries()) {
    const from = byId.get(shift.from);
    const to = byId.get(shift.to);
    if (!from || !to) throw badRequest('Unknown channel in shifts');
    const amount = Math.min(shift.amount, from.budget);
    if (shift.amount - from.budget > 0.005) {
      issues.push({
        index,
        tone: 'warning',
        message: `${from.fullLabel} only has ${fmtMoney(from.budget)} of campaign budget, so ${fmtMoney(from.budget)} was used instead of ${fmtMoney(shift.amount)}.`,
      });
    }
    if (amount <= 0.005) {
      issues.push({
        index,
        tone: 'error',
        message: `${from.fullLabel} has no campaign budget left to move. Allocate budget to a campaign there first, or choose another source channel.`,
      });
      continue;
    }
    from.budget = round(from.budget - amount);
    to.budget = round(to.budget + amount);
    applied.push({ ...shift, amount: round(amount) });
  }

  const baselineTotalsRaw = baseChannels.reduce(
    (acc, c) => {
      acc.budget += c.budget;
      acc.spend += c.spend;
      acc.revenue += c.revenue;
      acc.leads += c.leads;
      acc.conversions += c.conversions;
      return acc;
    },
    { budget: 0, spend: 0, revenue: 0, leads: 0, conversions: 0 }
  );
  const blendedRoas = baselineTotalsRaw.spend > 0 ? baselineTotalsRaw.revenue / baselineTotalsRaw.spend : 0;
  const blendedCpl = baselineTotalsRaw.leads > 0 ? baselineTotalsRaw.spend / baselineTotalsRaw.leads : 0;

  const projected = state.map((c) => {
    const base = baseById.get(c.channel);
    // A budget change is assumed to move spend by the same amount (down to zero).
    const spend = round(Math.max(0, base.spend + (c.budget - base.budget)));
    let revenue = 0;
    let leads = 0;
    let conversions = 0;
    let efficiencyFactor = 1;
    let assumed = false;
    if (base.spend > 0) {
      const factor = spend > 0 ? (spend / base.spend) ** FORECAST_ELASTICITY : 0;
      efficiencyFactor = round(factor, 3);
      revenue = round(base.revenue * factor);
      leads = round(base.leads * factor, 1);
      conversions = round(base.conversions * factor, 1);
    } else if (spend > 0) {
      // No spend history for this channel: assume workspace-average efficiency with a 15% haircut.
      efficiencyFactor = 0.85;
      assumed = true;
      revenue = round(spend * blendedRoas * 0.85);
      leads = blendedCpl > 0 ? round(spend / blendedCpl, 1) : 0;
      conversions = leads;
    }
    return { ...base, ...c, spend, revenue, leads, conversions, efficiencyFactor, assumed };
  });

  const baselineTotals = summarizeChannels(baseChannels, baseById);
  const projectedTotals = summarizeChannels(projected, baseById);

  for (const c of projected) {
    const base = baseById.get(c.channel);
    if (c.assumed && c.budget - base.budget > 0.005) {
      issues.push({
        tone: 'warning',
        message: `${c.fullLabel} has no trailing spend, so the extra budget there is valued at the workspace-average return minus 15%.`,
      });
    }
  }

  return { projected, baselineTotals, projectedTotals, applied, issues };
}

function buildDelta(baseline, projected) {
  return {
    budget: round(projected.budget - baseline.budget),
    spend: round(projected.spend - baseline.spend),
    revenue: round(projected.revenue - baseline.revenue),
    leads: round(projected.leads - baseline.leads, 1),
    conversions: round(projected.conversions - baseline.conversions, 1),
    profit: round(projected.profit - baseline.profit),
    roas: round(projected.roas - baseline.roas),
    roiPts: round(projected.roi - baseline.roi, 1),
    revenuePct: baseline.revenue > 0 ? round(((projected.revenue - baseline.revenue) / baseline.revenue) * 100, 1) : 0,
  };
}

function planNotes() {
  return [
    `Revenue and leads are modelled with a spend elasticity of ${FORECAST_ELASTICITY}: a 10% budget increase is expected to return about 8.5% more revenue (diminishing returns), and a 10% cut costs about 8.5%.`,
    'Spend moves one-for-one with campaign budget changes, floored at zero. Unchanged channels keep their trailing 30-day results.',
    'Channel budgets are the sum of campaign budgets (total budget of every campaign in that channel). Applying a shift updates campaign budgets proportionally and resets the affected budget alert levels.',
  ];
}

/** Simulate moving campaign budget between channels; nothing is saved. */
export async function simulateBudgetShift(workspaceId, { shifts = [], lookback = 30 } = {}) {
  const normalized = normalizeShifts(shifts);
  const { channels: baseChannels, period } = await loadChannelState(workspaceId, lookback);
  const plan = planShifts(baseChannels, normalized);
  return {
    simulatedAt: new Date().toISOString(),
    lookbackDays: lookback,
    period,
    elasticity: FORECAST_ELASTICITY,
    inputs: { shifts: normalized },
    applied: plan.applied,
    baseline: plan.baselineTotals,
    projected: plan.projectedTotals,
    delta: buildDelta(plan.baselineTotals, plan.projectedTotals),
    channels: buildChannelRows(baseChannels, plan),
    issues: plan.issues,
    notes: planNotes(),
  };
}

function buildChannelRows(baseChannels, plan) {
  const baseById = new Map(baseChannels.map((c) => [c.channel, c]));
  return plan.projected.map((c) => {
    const base = baseById.get(c.channel);
    return {
      channel: c.channel,
      label: c.label,
      fullLabel: c.fullLabel,
      color: c.color,
      baselineBudget: round(base.budget),
      projectedBudget: round(c.budget),
      budgetDelta: round(c.budget - base.budget),
      baselineSpend: round(base.spend),
      projectedSpend: round(c.spend),
      spendDelta: round(c.spend - base.spend),
      baselineRevenue: round(base.revenue),
      projectedRevenue: round(c.revenue),
      revenueDelta: round(c.revenue - base.revenue),
      baselineLeads: round(base.leads, 1),
      projectedLeads: round(c.leads, 1),
      baselineRoas: base.spend > 0 ? round(base.revenue / base.spend) : 0,
      projectedRoas: c.spend > 0 ? round(c.revenue / c.spend) : 0,
      baselineRoi: base.spend > 0 ? round(((base.revenue - base.spend) / base.spend) * 100) : 0,
      projectedRoi: c.spend > 0 ? round(((c.revenue - c.spend) / c.spend) * 100) : 0,
      efficiencyFactor: c.efficiencyFactor,
      assumed: c.assumed,
    };
  });
}

/** Split `newTotal` across campaigns in proportion to their current budgets. */
function splitBudget(campaigns, newTotal) {
  const target = round(newTotal, 2);
  const n = campaigns.length;
  if (!n) return [];
  const currentTotal = campaigns.reduce((sum, c) => sum + (c.totalBudget || 0), 0);
  let remaining = target;
  return campaigns.map((campaign, index) => {
    let after;
    if (index === n - 1) {
      after = round(Math.max(0, remaining), 2);
    } else {
      const share = currentTotal > 0 ? ((campaign.totalBudget || 0) / currentTotal) * target : target / n;
      after = round(Math.max(0, Math.min(share, remaining)), 2);
    }
    remaining = round(remaining - after, 2);
    return { campaign, before: round(campaign.totalBudget || 0), after };
  });
}

/**
 * Apply simulated shifts to real campaign budgets. Each channel's new budget
 * total is distributed across its campaigns in proportion to their current
 * budgets, and the linked Budget record is synced.
 */
export async function applyBudgetShift(workspaceId, { shifts = [], lookback = 30, actor = null, ip = '' } = {}) {
  const normalized = normalizeShifts(shifts);
  if (!normalized.length) throw badRequest('Add at least one budget shift before applying');
  const { channels: baseChannels, period } = await loadChannelState(workspaceId, lookback);
  const plan = planShifts(baseChannels, normalized);
  if (!plan.applied.length) {
    const reason = plan.issues.find((i) => i.tone === 'error')?.message || 'No budget could be moved with these shifts.';
    throw badRequest(reason);
  }

  const issues = [...plan.issues];
  const changes = [];
  const skipped = [];

  for (const row of plan.channels || buildChannelRows(baseChannels, plan)) {
    if (Math.abs(row.budgetDelta) < 0.005) continue;
    const all = await Campaign.find({ workspace: workspaceId, channel: row.channel }).lean();
    const pool = all;
    if (!pool.length) {
      issues.push({ tone: 'warning', message: `${row.fullLabel} has no campaigns to absorb its budget change; that part of the shift was skipped.` });
      skipped.push(row.channel);
      continue;
    }
    const campaigns = pool.map((c) => ({ _id: c._id, name: c.name, totalBudget: c.totalBudget || 0 }));
    const rows = splitBudget(campaigns, row.projectedBudget);
    for (const item of rows) {
      if (Math.abs(item.after - item.before) < 0.005) continue;
      await Campaign.updateOne({ _id: item.campaign._id, workspace: workspaceId }, { totalBudget: item.after });
      await syncCampaignBudget(item.campaign._id, workspaceId);
      changes.push({
        campaignId: String(item.campaign._id),
        name: item.campaign.name,
        channel: row.channel,
        channelLabel: row.label,
        before: item.before,
        after: item.after,
        delta: round(item.after - item.before),
      });
    }
  }

  if (!changes.length) throw badRequest('No campaign budgets changed — there were no open campaigns to update.');

  const movedTotal = round(plan.applied.reduce((sum, s) => sum + s.amount, 0));
  const label = (id) => channelMap[id]?.label || id;
  const summaryText = plan.applied
    .map((s) => `${fmtMoney(s.amount)} from ${label(s.from)} to ${label(s.to)}`)
    .join('; ');
  const summary = `Budget reallocated: ${summaryText}`;

  await logActivity(workspaceId, actor, {
    action: 'budget.shift_applied',
    entityType: 'budget',
    summary,
    ip,
    meta: { shifts: plan.applied, changes: changes.length, period, lookbackDays: lookback },
  });
  await createNotification({
    workspace: workspaceId,
    type: 'system',
    severity: 'info',
    title: 'Campaign budgets reallocated',
    message: `${summaryText}. ${changes.length} campaign budget${changes.length === 1 ? '' : 's'} updated. Expected revenue impact for the next ${lookback} days: ${plan.projectedTotals.revenue >= plan.baselineTotals.revenue ? '+' : ''}${fmtMoney(plan.projectedTotals.revenue - plan.baselineTotals.revenue)}.`,
    link: '/budgets',
    meta: { shifts: plan.applied, changes: changes.length },
  });

  return {
    appliedAt: new Date().toISOString(),
    lookbackDays: lookback,
    period,
    elasticity: FORECAST_ELASTICITY,
    applied: plan.applied,
    movedTotal,
    changes,
    skipped,
    issues,
    baseline: plan.baselineTotals,
    projected: plan.projectedTotals,
    delta: buildDelta(plan.baselineTotals, plan.projectedTotals),
    channels: buildChannelRows(baseChannels, plan),
    message: summary,
    notes: planNotes(),
  };
}
