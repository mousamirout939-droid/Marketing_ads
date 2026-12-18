import mongoose from 'mongoose';
import { CampaignMetric } from '../models/CampaignMetric.js';
import { Campaign } from '../models/Campaign.js';
import { Lead } from '../models/Lead.js';
import { CHANNELS } from '../utils/constants.js';
import { deriveMetrics, round } from '../utils/metrics.js';
import { changePct, dayKey, previousPeriod } from '../utils/dates.js';

const oid = (id) => new mongoose.Types.ObjectId(String(id));
const channelMap = Object.fromEntries(CHANNELS.map((c) => [c.id, c]));

function baseMatch(workspaceId, start, end, extra = {}) {
  const match = { workspace: oid(workspaceId), date: { $gte: start, $lte: end }, ...extra };
  return match;
}

export async function getTotals(workspaceId, start, end, extra = {}) {
  const [row] = await CampaignMetric.aggregate([
    { $match: baseMatch(workspaceId, start, end, extra) },
    {
      $group: {
        _id: null,
        impressions: { $sum: '$impressions' },
        clicks: { $sum: '$clicks' },
        leads: { $sum: '$leads' },
        conversions: { $sum: '$conversions' },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return deriveMetrics(row || {});
}

export async function getDailySeries(workspaceId, start, end, extra = {}) {
  const rows = await CampaignMetric.aggregate([
    { $match: baseMatch(workspaceId, start, end, extra) },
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
    { $sort: { _id: 1 } },
  ]);
  const byDay = new Map(rows.map((r) => [r._id, r]));
  const series = [];
  const cursor = new Date(start);
  const limit = new Date(end);
  while (cursor <= limit) {
    const key = dayKey(cursor);
    const row = byDay.get(key);
    const values = deriveMetrics(row || {});
    series.push({ date: key, ...values });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return series;
}

export async function getChannelBreakdown(workspaceId, start, end) {
  const rows = await CampaignMetric.aggregate([
    { $match: baseMatch(workspaceId, start, end) },
    {
      $group: {
        _id: '$channel',
        impressions: { $sum: '$impressions' },
        clicks: { $sum: '$clicks' },
        leads: { $sum: '$leads' },
        conversions: { $sum: '$conversions' },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
      },
    },
    { $project: { _id: 0, channel: '$_id', impressions: 1, clicks: 1, leads: 1, conversions: 1, spend: 1, revenue: 1 } },
  ]);
  const metricsByChannel = new Map(rows.map((r) => [r.channel, r]));
  const counts = await Campaign.aggregate([
    { $match: { workspace: oid(workspaceId) } },
    { $group: { _id: { channel: '$channel', status: '$status' }, count: { $sum: 1 } } },
  ]);
  return CHANNELS.map((channel) => {
    const raw = metricsByChannel.get(channel.id) || {};
    const metrics = deriveMetrics(raw);
    const channelCampaigns = counts.filter((c) => c._id.channel === channel.id);
    return {
      channel: channel.id,
      label: channel.short,
      fullLabel: channel.label,
      color: channel.color,
      campaigns: channelCampaigns.reduce((sum, c) => sum + c.count, 0),
      activeCampaigns: channelCampaigns.filter((c) => c._id.status === 'active').reduce((sum, c) => sum + c.count, 0),
      ...metrics,
    };
  }).sort((a, b) => b.spend - a.spend);
}

export async function getCampaignPerformance(workspaceId, start, end, options = {}) {
  const match = baseMatch(
    workspaceId,
    start,
    end,
    {
      ...(options.campaignIds ? { campaign: { $in: options.campaignIds.map(oid) } } : {}),
      ...(options.channel && options.channel !== 'all' ? { channel: options.channel } : {}),
    }
  );
  const rows = await CampaignMetric.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$campaign',
        impressions: { $sum: '$impressions' },
        clicks: { $sum: '$clicks' },
        leads: { $sum: '$leads' },
        conversions: { $sum: '$conversions' },
        spend: { $sum: '$spend' },
        revenue: { $sum: '$revenue' },
        days: { $sum: 1 },
      },
    },
  ]);
  const metricsByCampaign = new Map(rows.map((r) => [String(r._id), r]));
  const query = {
    workspace: workspaceId,
    ...(options.campaignIds ? { _id: { $in: options.campaignIds } } : {}),
    ...(options.channel && options.channel !== 'all' ? { channel: options.channel } : {}),
  };
  const campaigns = await Campaign.find(query).populate('audience', 'name').populate('assignedTo', 'name avatarColor').lean();

  return campaigns
    .map((campaign) => {
      const raw = metricsByCampaign.get(String(campaign._id)) || {};
      return {
        ...campaign,
        metrics: deriveMetrics(raw),
        activeDays: raw.days || 0,
      };
    })
    .sort((a, b) => b.metrics.spend - a.metrics.spend);
}

export async function getStatusCounts(workspaceId) {
  const rows = await Campaign.aggregate([
    { $match: { workspace: oid(workspaceId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const counts = { total: 0, active: 0, paused: 0, draft: 0, completed: 0 };
  rows.forEach((row) => {
    counts[row._id] = row.count;
    counts.total += row.count;
  });
  return counts;
}

export async function getDashboardData(workspaceId, range) {
  const { start, end } = range;
  const prev = previousPeriod(range);
  const [totals, previous, statusCounts, series, channels, campaignPerformance] = await Promise.all([
    getTotals(workspaceId, start, end),
    getTotals(workspaceId, prev.start, prev.end),
    getStatusCounts(workspaceId),
    getDailySeries(workspaceId, start, end),
    getChannelBreakdown(workspaceId, start, end),
    getCampaignPerformance(workspaceId, start, end),
  ]);

  const allocated = campaignPerformance.reduce((sum, c) => sum + (c.totalBudget || 0), 0);
  const recentLeads = await Lead.find({ workspace: workspaceId })
    .sort({ createdAt: -1 })
    .limit(5)
    .populate('campaign', 'name channel')
    .populate('assignedTo', 'name avatarColor')
    .lean();

  const funnel = [
    { stage: 'Impressions', value: totals.impressions, color: '#8B7CFF' },
    { stage: 'Clicks', value: totals.clicks, color: '#6D4AFF' },
    { stage: 'Leads', value: totals.leads, color: '#4B3BC7' },
    { stage: 'Conversions', value: totals.conversions, color: '#2C2270' },
  ].map((step, index, arr) => ({
    ...step,
    rate: index === 0 ? 100 : round((step.value / Math.max(1, arr[index - 1].value)) * 100, 1),
  }));

  const sparkline = series.map((d) => ({ date: d.date, spend: d.spend, revenue: d.revenue, clicks: d.clicks, leads: d.leads }));

  return {
    range: { start: dayKey(start), end: dayKey(end), days: range.dayCount, key: range.range },
    kpis: totals,
    previous,
    deltas: {
      spend: changePct(totals.spend, previous.spend),
      impressions: changePct(totals.impressions, previous.impressions),
      clicks: changePct(totals.clicks, previous.clicks),
      leads: changePct(totals.leads, previous.leads),
      conversions: changePct(totals.conversions, previous.conversions),
      roi: changePct(totals.roi, previous.roi),
      revenue: changePct(totals.revenue, previous.revenue),
      ctr: changePct(totals.ctr, previous.ctr),
    },
    campaigns: statusCounts,
    budget: {
      allocated: round(allocated),
      remaining: round(Math.max(0, allocated - totals.spend)),
      utilization: allocated > 0 ? round((totals.spend / allocated) * 100, 1) : 0,
      revenue: totals.revenue,
    },
    series,
    sparkline,
    channels,
    campaignPerformance: campaignPerformance.slice(0, 6),
    topCampaigns: [...campaignPerformance].sort((a, b) => b.metrics.roi - a.metrics.roi).slice(0, 5),
    recentLeads,
    funnel,
  };
}

export async function getAnalyticsData(workspaceId, range, channel = 'all') {
  const { start, end } = range;
  const extra = channel && channel !== 'all' ? { channel } : {};
  const [totals, previous, series, channels, campaignPerformance] = await Promise.all([
    getTotals(workspaceId, start, end, extra),
    getTotals(workspaceId, previousPeriod(range).start, previousPeriod(range).end, extra),
    getDailySeries(workspaceId, start, end, extra),
    getChannelBreakdown(workspaceId, start, end),
    getCampaignPerformance(workspaceId, start, end, { channel }),
  ]);

  const filteredCampaigns = campaignPerformance;

  return {
    range: { start: dayKey(start), end: dayKey(end), days: range.dayCount, key: range.range },
    channel,
    totals,
    previous,
    deltas: {
      ctr: changePct(totals.ctr, previous.ctr),
      cpc: changePct(totals.cpc, previous.cpc),
      cpm: changePct(totals.cpm, previous.cpm),
      cpa: changePct(totals.cpa, previous.cpa),
      cpl: changePct(totals.cpl, previous.cpl),
      roi: changePct(totals.roi, previous.roi),
      conversions: changePct(totals.conversions, previous.conversions),
      spend: changePct(totals.spend, previous.spend),
    },
    series,
    channels,
    campaigns: filteredCampaigns,
    campaignCount: filteredCampaigns.length,
    funnel: [
      { stage: 'Impressions', value: totals.impressions },
      { stage: 'Clicks', value: totals.clicks },
      { stage: 'Leads', value: totals.leads },
      { stage: 'Conversions', value: totals.conversions },
    ],
    channelMeta: channelMap[channel] || null,
  };
}

export { channelMap };
