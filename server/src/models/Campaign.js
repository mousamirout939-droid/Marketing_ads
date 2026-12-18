import mongoose from 'mongoose';
import { CHANNEL_IDS, CAMPAIGN_STATUS, CAMPAIGN_OBJECTIVES } from '../utils/constants.js';

const campaignSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: { type: String, required: [true, 'Campaign name is required'], trim: true, maxlength: 120 },
    channel: { type: String, enum: CHANNEL_IDS, required: true },
    status: { type: String, enum: CAMPAIGN_STATUS, default: 'draft', index: true },
    objective: { type: String, enum: CAMPAIGN_OBJECTIVES, default: 'leads' },
    description: { type: String, trim: true, maxlength: 600, default: '' },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    totalBudget: { type: Number, min: 0, default: 0 },
    dailyBudget: { type: Number, min: 0, default: 0 },
    spent: { type: Number, min: 0, default: 0 },
    audience: { type: mongoose.Schema.Types.ObjectId, ref: 'Audience' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    tags: [{ type: String, trim: true, maxlength: 30 }],
    landingUrl: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 1000, default: '' },
    demo: { type: Boolean, default: false },
    external: {
      provider: { type: String, enum: ['none', 'google_ads', 'meta_ads'], default: 'none' },
      externalId: String,
      lastSyncedAt: Date,
    },
  },
  { timestamps: true }
);

campaignSchema.index({ workspace: 1, createdAt: -1 });
campaignSchema.index({ workspace: 1, name: 'text', tags: 'text' });
campaignSchema.path('endDate').validate(function endAfterStart(value) {
  return !this.startDate || value >= this.startDate;
}, 'End date must be on or after the start date');

export const Campaign = mongoose.model('Campaign', campaignSchema);
