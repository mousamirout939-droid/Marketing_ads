import mongoose from 'mongoose';

export const EMAIL_TYPES = ['weekly_digest', 'budget_alert', 'test', 'system'];

const emailOutboxSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    to: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true, maxlength: 200 },
    text: { type: String, required: true, maxlength: 20000 },
    html: { type: String, default: '', maxlength: 40000 },
    type: { type: String, enum: EMAIL_TYPES, default: 'system' },
    status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued', index: true },
    // `console` means no SMTP server was configured; the message was rendered and logged only.
    transport: { type: String, enum: ['', 'smtp', 'console'], default: '' },
    attempts: { type: Number, default: 0 },
    error: { type: String, maxlength: 400, default: '' },
    sentAt: Date,
    dedupeKey: { type: String },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

emailOutboxSchema.index({ workspace: 1, createdAt: -1 });
emailOutboxSchema.index({ dedupeKey: 1 }, { unique: true, sparse: true });

export const EmailOutbox = mongoose.model('EmailOutbox', emailOutboxSchema);
