import mongoose from 'mongoose';

export const INTEGRATION_PROVIDERS = ['google_ads', 'meta_ads'];

const integrationSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: INTEGRATION_PROVIDERS, required: true },
    // `live` calls the provider API directly; `sandbox` generates synthetic rows for testing the pipeline.
    mode: { type: String, enum: ['live', 'sandbox'], default: 'sandbox' },
    accountId: { type: String, trim: true, maxlength: 120, required: true },
    accountName: { type: String, trim: true, maxlength: 160, default: '' },
    // AES-256-GCM payload produced by utils/crypto.js. Never selected by default, never returned by the API.
    encryptedCredentials: { type: String, select: false },
    status: { type: String, enum: ['connected', 'error'], default: 'connected' },
    autoSync: { type: Boolean, default: false },
    lastSyncAt: Date,
    lastSyncStatus: { type: String, enum: ['', 'success', 'error'], default: '' },
    lastError: { type: String, maxlength: 400, default: '' },
    connectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

integrationSchema.index({ workspace: 1, provider: 1 }, { unique: true });

export const Integration = mongoose.model('Integration', integrationSchema);
