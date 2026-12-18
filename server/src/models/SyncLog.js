import mongoose from 'mongoose';

const syncLogSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: ['google_ads', 'meta_ads', 'csv'], required: true },
    integration: { type: mongoose.Schema.Types.ObjectId, ref: 'Integration' },
    // live = provider API, sandbox = synthetic rows, manual = CSV upload.
    mode: { type: String, enum: ['live', 'sandbox', 'manual'], default: 'manual' },
    status: { type: String, enum: ['success', 'error'], default: 'success' },
    records: { type: Number, default: 0 },
    createdCampaigns: { type: Number, default: 0 },
    matchedCampaigns: { type: Number, default: 0 },
    skipped: { type: Number, default: 0 },
    dateFrom: Date,
    dateTo: Date,
    message: { type: String, maxlength: 500, default: '' },
    durationMs: { type: Number, default: 0 },
    triggeredBy: { type: String, enum: ['manual', 'scheduler'], default: 'manual' },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    userName: { type: String, default: '' },
  },
  { timestamps: true }
);

syncLogSchema.index({ workspace: 1, createdAt: -1 });

export const SyncLog = mongoose.model('SyncLog', syncLogSchema);
