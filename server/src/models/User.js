import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { ROLES } from '../utils/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
    },
    password: { type: String, required: true, minlength: 8, select: false },
    role: { type: String, enum: ROLES, default: 'owner' },
    // Every user belongs to a workspace. Owners point at themselves.
    workspace: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    company: { type: String, trim: true, maxlength: 120, default: 'My workspace' },
    title: { type: String, trim: true, maxlength: 80, default: 'Marketing lead' },
    phone: { type: String, trim: true, maxlength: 32, default: '' },
    timezone: { type: String, default: 'UTC' },
    theme: { type: String, enum: ['light', 'dark', 'system'], default: 'system' },
    avatarColor: { type: String, default: '#6D4AFF' },
    isActive: { type: Boolean, default: true },
    lastLoginAt: Date,
    passwordResetToken: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    mustChangePassword: { type: Boolean, default: false },
    twoFactorEnabled: { type: Boolean, default: false, select: false },
    twoFactorSecret: { type: String, select: false },
    twoFactorRecoveryCodes: [{ type: String, select: false }],
    preferences: {
      emailAlerts: { type: Boolean, default: true },
      weeklyDigest: { type: Boolean, default: true },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.passwordResetToken;
        delete ret.passwordResetExpires;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.createPasswordResetToken = function createPasswordResetToken() {
  const raw = crypto.randomBytes(32).toString('hex');
  this.passwordResetToken = crypto.createHash('sha256').update(raw).digest('hex');
  this.passwordResetExpires = new Date(Date.now() + 1000 * 60 * 30);
  return raw;
};

userSchema.statics.hashResetToken = (raw) => crypto.createHash('sha256').update(raw).digest('hex');

export const User = mongoose.model('User', userSchema);
