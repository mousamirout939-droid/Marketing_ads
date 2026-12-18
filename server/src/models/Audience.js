import mongoose from 'mongoose';

const audienceSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Audience name is required'], trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    demographics: {
      ageMin: { type: Number, min: 13, max: 100, default: 18 },
      ageMax: { type: Number, min: 13, max: 100, default: 65 },
      gender: { type: String, enum: ['all', 'female', 'male', 'other'], default: 'all' },
      locations: [{ type: String, trim: true }],
      interests: [{ type: String, trim: true }],
      devices: [{ type: String, enum: ['mobile', 'desktop', 'tablet', 'connected_tv'] }],
      income: { type: String, enum: ['any', 'low', 'middle', 'high'], default: 'any' },
    },
    estimatedSize: { type: Number, min: 0, default: 0 },
    status: { type: String, enum: ['active', 'draft', 'archived'], default: 'active' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

audienceSchema.index({ workspace: 1, createdAt: -1 });

export const Audience = mongoose.model('Audience', audienceSchema);
