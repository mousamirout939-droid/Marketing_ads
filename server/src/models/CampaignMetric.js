import mongoose from 'mongoose';
import { CHANNEL_IDS } from '../utils/constants.js';

const metricSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
    date: { type: Date, required: true },
    channel: { type: String, enum: CHANNEL_IDS, required: true },
    impressions: { type: Number, min: 0, default: 0 },
    clicks: { type: Number, min: 0, default: 0 },
    leads: { type: Number, min: 0, default: 0 },
    conversions: { type: Number, min: 0, default: 0 },
    spend: { type: Number, min: 0, default: 0 },
    revenue: { type: Number, min: 0, default: 0 },
    source: { type: String, enum: ['demo', 'manual', 'google_ads', 'meta_ads'], default: 'demo' },
  },
  { timestamps: true }
);

metricSchema.index({ campaign: 1, date: 1 }, { unique: true });
metricSchema.index({ workspace: 1, date: 1 });
metricSchema.index({ workspace: 1, channel: 1, date: 1 });

export const CampaignMetric = mongoose.model('CampaignMetric', metricSchema);
