/** Derive the marketing KPIs used across the dashboard. Ratios are returned as percentages where noted. */
export function deriveMetrics(raw = {}) {
  const impressions = Number(raw.impressions) || 0;
  const clicks = Number(raw.clicks) || 0;
  const leads = Number(raw.leads) || 0;
  const conversions = Number(raw.conversions) || 0;
  const spend = Number(raw.spend) || 0;
  const revenue = Number(raw.revenue) || 0;

  const safe = (numerator, denominator, multiplier = 1) =>
    denominator > 0 ? (numerator / denominator) * multiplier : 0;
  const round = (value) => Math.round(value * 100) / 100;

  return {
    impressions,
    clicks,
    leads,
    conversions,
    spend: round(spend),
    revenue: round(revenue),
    ctr: round(safe(clicks, impressions, 100)),
    cpc: round(safe(spend, clicks)),
    cpm: round(safe(spend, impressions, 1000)),
    cpa: round(safe(spend, conversions)),
    cpl: round(safe(spend, leads)),
    conversionRate: round(safe(conversions, clicks, 100)),
    leadRate: round(safe(leads, clicks, 100)),
    roas: round(safe(revenue, spend)),
    roi: round(safe(revenue - spend, spend, 100)),
    profit: round(revenue - spend),
  };
}

export const METRIC_SUM_STAGE = {
  $group: {
    _id: null,
    impressions: { $sum: '$impressions' },
    clicks: { $sum: '$clicks' },
    leads: { $sum: '$leads' },
    conversions: { $sum: '$conversions' },
    spend: { $sum: '$spend' },
    revenue: { $sum: '$revenue' },
  },
};

export function sumPipeline(match = {}) {
  return [{ $match: match }, METRIC_SUM_STAGE, { $project: { _id: 0 } }];
}

export function round(value, places = 2) {
  const factor = 10 ** places;
  return Math.round((Number(value) || 0) * factor) / factor;
}
