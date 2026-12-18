import { getForecast, simulateBudgetShift, applyBudgetShift } from '../services/forecastService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const forecast = asyncHandler(async (req, res) => {
  const { lookback, horizon } = req.validatedQuery || req.query;
  const data = await getForecast(req.workspaceId, { lookback: Number(lookback) || 30, horizon: Number(horizon) || 30 });
  res.json({ success: true, ...data });
});

export const simulate = asyncHandler(async (req, res) => {
  const data = await simulateBudgetShift(req.workspaceId, req.body);
  res.json({ success: true, ...data });
});

export const applyShift = asyncHandler(async (req, res) => {
  const data = await applyBudgetShift(req.workspaceId, { ...req.body, actor: req.user, ip: req.ip || '' });
  res.json({ success: true, ...data });
});
