import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveRange } from '../utils/dates.js';
import { getAnalyticsData, getDashboardData } from '../services/analyticsService.js';
import { generateInsights } from '../services/insightService.js';

export const getDashboard = asyncHandler(async (req, res) => {
  const range = resolveRange(req.query);
  const data = await getDashboardData(req.workspaceId, range);
  res.json({ success: true, ...data, dataSource: 'MongoDB campaign metrics' });
});

export const getAnalytics = asyncHandler(async (req, res) => {
  const range = resolveRange(req.query);
  const data = await getAnalyticsData(req.workspaceId, range, req.query.channel || 'all');
  res.json({ success: true, ...data });
});

export const getInsights = asyncHandler(async (req, res) => {
  const range = resolveRange({ ...req.query, range: req.query.range || '30d' });
  const data = await generateInsights(req.workspaceId, range);
  res.json({ success: true, range: req.query.range || '30d', ...data });
});
