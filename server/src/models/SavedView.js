import mongoose from 'mongoose';

const savedViewSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    module: { type: String, required: true, enum: ['campaigns', 'leads', 'audiences', 'analytics', 'reports'] },
    filters: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

savedViewSchema.index({ workspace: 1, module: 1, createdBy: 1 });

export const SavedView = mongoose.model('SavedView', savedViewSchema);
