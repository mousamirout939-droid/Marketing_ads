import mongoose from 'mongoose';
import { ROLES } from '../utils/constants.js';

const teamMemberSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ROLES.filter((r) => r !== 'owner'), default: 'viewer' },
    title: { type: String, trim: true, maxlength: 80, default: 'Team member' },
    status: { type: String, enum: ['active', 'invited', 'disabled'], default: 'active' },
    assignedCampaigns: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Campaign' }],
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

teamMemberSchema.index({ workspace: 1, createdAt: -1 });

export const TeamMember = mongoose.model('TeamMember', teamMemberSchema);
