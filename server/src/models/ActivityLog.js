import mongoose from 'mongoose';

const activityLogSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, default: 'System' },
    actorEmail: { type: String, default: '' },
    actorRole: { type: String, default: '' },
    // Dotted verb, e.g. campaign.created, budget.shift_applied, integration.synced
    action: { type: String, required: true, index: true },
    entityType: { type: String, default: 'workspace' },
    entityId: { type: String, default: '' },
    summary: { type: String, required: true, maxlength: 400 },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '' },
  },
  { timestamps: true }
);

activityLogSchema.index({ workspace: 1, createdAt: -1 });
activityLogSchema.index({ workspace: 1, action: 1, createdAt: -1 });

export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);
