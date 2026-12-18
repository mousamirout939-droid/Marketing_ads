import { asyncHandler } from '../utils/asyncHandler.js';
import { logRequestActivity } from '../services/activityService.js';
import { resolveRange } from '../utils/dates.js';
import { buildReport } from '../services/reportService.js';
import { generateInsights } from '../services/insightService.js';

export const downloadReport = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const range = resolveRange(query);
  const format = ['csv', 'pdf', 'xlsx'].includes(query.format) ? query.format : 'csv';
  const report = await buildReport(req.workspaceId, range, format, query.channel || 'all');
  await logRequestActivity(req, { action: 'report.exported', entityType: 'report', summary: `Exported ${format.toUpperCase()} report for ${query.range || '30d'}${query.channel && query.channel !== 'all' ? ` (${query.channel})` : ''}.`, meta: { format, range: query.range || '30d', channel: query.channel || 'all' } });
  res.setHeader('Content-Type', report.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
  res.setHeader('Content-Length', report.buffer.length);
  res.setHeader('Cache-Control', 'no-store');
  res.send(report.buffer);
});

export const previewReport = asyncHandler(async (req, res) => {
  const range = resolveRange(req.query);
  const insights = await generateInsights(req.workspaceId, range);
  res.json({
    success: true,
    range: { start: range.start, end: range.end },
    healthScore: insights.healthScore,
    summary: insights.summary,
    availableFormats: ['pdf', 'xlsx', 'csv'],
    note: 'Reports are generated on the server from workspace metrics. Downloads use the current range filter.',
  });
});
