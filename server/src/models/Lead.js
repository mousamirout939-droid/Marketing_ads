import mongoose from 'mongoose';
import { LEAD_STATUS, CHANNEL_IDS } from '../utils/constants.js';

const leadSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Lead name is required'], trim: true, maxlength: 100 },
    email: { type: String, lowercase: true, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    company: { type: String, trim: true, default: '' },
    jobTitle: { type: String, trim: true, default: '' },
    status: { type: String, enum: LEAD_STATUS, default: 'new', index: true },
    source: { type: String, enum: [...CHANNEL_IDS, 'referral', 'organic'], default: 'google' },
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    value: { type: Number, min: 0, default: 0 },
    notes: { type: String, maxlength: 2000, default: '' },
    tags: [{ type: String, trim: true }],
    lastContactedAt: Date,
    wonAt: Date,
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

leadSchema.index({ workspace: 1, createdAt: -1 });
leadSchema.index({ workspace: 1, name: 'text', email: 'text', company: 'text' });

export const Lead = mongoose.model('Lead', leadSchema);
