import mongoose from 'mongoose';

const webhookDeliverySchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    url: { type: String, required: true },
    event: { type: String, required: true, index: true },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['queued', 'delivered', 'failed'], default: 'queued', index: true },
    attempts: { type: Number, default: 0 },
    lastError: { type: String, default: '' },
  },
  { timestamps: true }
);

export const WebhookDelivery = mongoose.model('WebhookDelivery', webhookDeliverySchema);
