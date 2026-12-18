import mongoose from 'mongoose';

const budgetSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    campaign: { type: mongoose.Schema.Types.ObjectId, ref: 'Campaign', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    alertThreshold: { type: Number, min: 1, max: 100, default: 80 },
    notes: { type: String, maxlength: 500, default: '' },
    lastAlertLevel: { type: Number, enum: [0, 80, 100], default: 0 },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

budgetSchema.index({ workspace: 1, periodStart: -1 });
budgetSchema.path('periodEnd').validate(function endAfterStart(value) {
  return !this.periodStart || value >= this.periodStart;
}, 'Budget period end must be after its start');

export const Budget = mongoose.model('Budget', budgetSchema);
