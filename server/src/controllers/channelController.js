import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveRange } from '../utils/dates.js';
import { getChannelBreakdown } from '../services/analyticsService.js';
import { Campaign } from '../models/Campaign.js';
import { env } from '../config/env.js';
import { CHANNELS } from '../utils/constants.js';

export const getChannels = asyncHandler(async (req, res) => {
  const range = resolveRange(req.query);
  const breakdown = await getChannelBreakdown(req.workspaceId, range.start, range.end);
  const campaigns = await Campaign.find({ workspace: req.workspaceId })
    .select('name channel status totalBudget')
    .sort({ name: 1 })
    .lean();

  const channels = CHANNELS.map((meta) => {
    const row = breakdown.find((b) => b.channel === meta.id) || {};
    return {
      ...meta,
      ...row,
      campaignList: campaigns.filter((c) => c.channel === meta.id),
      integration: {
        connected: meta.id === 'google' ? env.integrations.googleAds : meta.id === 'facebook' || meta.id === 'instagram' ? env.integrations.metaAds : false,
        status: 'demo',
        note:
          meta.id === 'email'
            ? 'Email performance is tracked from internal campaign metrics.'
            : 'Demo metrics only. Connect the platform API to sync live spend and results.',
      },
    };
  });

  res.json({
    success: true,
    range: { start: range.start, end: range.end },
    channels,
    integrations: {
      googleAds: env.integrations.googleAds ? 'credentials_detected' : 'not_connected',
      metaAds: env.integrations.metaAds ? 'credentials_detected' : 'not_connected',
      note: 'No external ads API is called by this demo. Channel numbers come from workspace metrics in MongoDB.',
    },
  });
});
