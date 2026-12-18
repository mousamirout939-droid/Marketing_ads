import { User } from '../models/User.js';
import { signToken, setAuthCookie, clearAuthCookie } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError, badRequest, unauthorized, notFound } from '../utils/ApiError.js';
import { env } from '../config/env.js';
import { seedWorkspace } from '../services/seedService.js';
import { createNotification } from '../services/notificationService.js';
import { logActivity, logRequestActivity } from '../services/activityService.js';
import crypto from 'node:crypto';
import { RefreshSession } from '../models/RefreshSession.js';

const REFRESH_COOKIE = 'orbit_refresh';
const base32Alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer) {
  let bits = '';
  let output = '';
  for (const byte of buffer) bits += byte.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) {
    const chunk = bits.slice(i, i + 5).padEnd(5, '0');
    output += base32Alphabet[parseInt(chunk, 2)];
  }
  return output;
}

function base32Decode(value) {
  const normalized = value.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const char of normalized) bits += base32Alphabet.indexOf(char).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

function verifyTotp(secret, code) {
  const key = base32Decode(secret);
  const counter = Math.floor(Date.now() / 30000);
  for (let offset = -1; offset <= 1; offset += 1) {
    const buffer = Buffer.alloc(8);
    buffer.writeBigUInt64BE(BigInt(counter + offset));
    const digest = crypto.createHmac('sha1', key).update(buffer).digest();
    const start = digest[digest.length - 1] & 15;
    const otp = ((digest[start] & 127) << 24 | (digest[start + 1] & 255) << 16 | (digest[start + 2] & 255) << 8 | (digest[start + 3] & 255)) % 1000000;
    if (otp.toString().padStart(6, '0') === code) return true;
  }
  return false;
}

async function issueRefreshSession(res, user) {
  const raw = crypto.randomBytes(48).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await RefreshSession.create({
    user: user._id,
    workspace: user.workspace || user._id,
    tokenHash,
    expiresAt,
  });
  res.cookie(REFRESH_COOKIE, raw, {
    httpOnly: true,
    secure: env.isProd && process.env.COOKIE_SECURE !== 'false',
    sameSite: process.env.COOKIE_SAME_SITE || (env.isProd ? 'none' : 'lax'),
    expires: expiresAt,
    path: '/api/auth',
  });
  return raw;
}

function authPayload(user) {
  return {
    user: user.toJSON(),
    token: signToken(user),
  };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, company } = req.body;
  const existing = await User.findOne({ email });
  if (existing) throw new ApiError(409, 'An account with that email already exists');

  const user = await User.create({
    name,
    email,
    password,
    role: 'owner',
    company: company || `${name.split(' ')[0]}'s workspace`,
  });
  user.workspace = user._id;
  await user.save({ validateBeforeSave: false });

  if (env.seedOnRegister) {
    try {
      await seedWorkspace({ workspaceId: user._id, ownerId: user._id, includeTeam: false, days: 75, seed: 7 });
    } catch (error) {
      console.error('[seed] could not create sample workspace', error);
    }
  }

  await logActivity(user.workspace, user.toObject(), { action: 'auth.registered', entityType: 'user', entityId: user._id, summary: `${user.name} created the workspace “${user.company}”.`, ip: req.ip || '' });
  const { token } = authPayload(user);
  setAuthCookie(res, token);
  await issueRefreshSession(res, user);
  res.status(201).json({
    success: true,
    message: 'Workspace created',
    ...authPayload(user),
    sampleData: env.seedOnRegister,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password +twoFactorEnabled +twoFactorSecret');
  if (!user || !(await user.comparePassword(password))) {
    throw unauthorized('Email or password is incorrect');
  }
  if (user.twoFactorEnabled) {
    if (!req.body.twoFactorCode || !verifyTotp(user.twoFactorSecret, req.body.twoFactorCode)) {
      return res.status(401).json({ success: false, message: 'Two-factor authentication required', code: 'TWO_FACTOR_REQUIRED' });
    }
  }
  if (!user.isActive) throw unauthorized('This account has been disabled. Ask your workspace owner for access.');
  user.lastLoginAt = new Date();
  await user.save({ validateBeforeSave: false });
  await logActivity(user.workspace, user.toObject(), { action: 'auth.signed_in', entityType: 'user', entityId: user._id, summary: `${user.name} signed in.`, ip: req.ip || '' });
  const { token } = authPayload(user);
  setAuthCookie(res, token);
  await issueRefreshSession(res, user);
  res.json({ success: true, message: 'Signed in', ...authPayload(user) });
});

export const logout = asyncHandler(async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (raw) {
    const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
    await RefreshSession.updateOne({ tokenHash }, { $set: { revokedAt: new Date() } });
  }
  clearAuthCookie(res);
  res.clearCookie(REFRESH_COOKIE, { httpOnly: true, path: '/api/auth' });
  res.json({ success: true, message: 'Signed out' });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  res.json({ success: true, user });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });
  const payload = {
    success: true,
    message: 'If an account exists for that email, a password reset link has been created.',
  };
  if (user) {
    const raw = user.createPasswordResetToken();
    await user.save({ validateBeforeSave: false });
    if (env.demoMode) {
      payload.demo = true;
      payload.resetToken = raw;
      payload.message = 'Demo mode: use the reset link below. Connect an email provider to send this automatically.';
    }
  }
  res.json(payload);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const hashed = User.hashResetToken(req.params.token || '');
  const user = await User.findOne({
    passwordResetToken: hashed,
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) throw badRequest('That reset link is invalid or has expired');
  user.password = req.body.password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  user.mustChangePassword = false;
  await user.save();
  const { token } = authPayload(user);
  setAuthCookie(res, token);
  res.json({ success: true, message: 'Password updated', ...authPayload(user) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+password');
  if (!user) throw notFound('Account not found');
  if (!(await user.comparePassword(req.body.currentPassword))) {
    throw badRequest('Your current password is incorrect');
  }
  user.password = req.body.newPassword;
  user.mustChangePassword = false;
  await user.save();
  await createNotification({
    workspace: req.workspaceId,
    type: 'system',
    severity: 'success',
    title: 'Password updated',
    message: 'Your account password was changed successfully.',
    link: '/settings',
  });
  await logRequestActivity(req, { action: 'auth.password_changed', entityType: 'user', entityId: user._id, summary: 'Changed account password.' });
  res.json({ success: true, message: 'Password changed' });
});

export const refresh = asyncHandler(async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE];
  if (!raw) throw unauthorized('Your refresh session expired');
  const tokenHash = crypto.createHash('sha256').update(raw).digest('hex');
  const session = await RefreshSession.findOne({ tokenHash, revokedAt: { $exists: false }, expiresAt: { $gt: new Date() } });
  if (!session) throw unauthorized('Your refresh session expired');
  const user = await User.findById(session.user).select('+twoFactorEnabled');
  if (!user || !user.isActive) throw unauthorized('This account is not active');

  await RefreshSession.updateOne({ _id: session._id }, { $set: { revokedAt: new Date() } });
  const { token } = authPayload(user);
  setAuthCookie(res, token);
  await issueRefreshSession(res, user);
  res.json({ success: true, token, user: user.toJSON() });
});

export const setupTwoFactor = asyncHandler(async (req, res) => {
  const secret = base32Encode(crypto.randomBytes(20));
  await User.findByIdAndUpdate(req.user._id, { $set: { twoFactorSecret: secret } });
  const issuer = 'Orbit';
  const otpauth = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;
  res.json({ success: true, secret, otpauth });
});

export const enableTwoFactor = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+twoFactorSecret');
  if (!user?.twoFactorSecret) throw badRequest('Set up a two-factor secret first');
  if (!verifyTotp(user.twoFactorSecret, String(req.body.code || ''))) throw badRequest('That authenticator code is invalid');
  user.twoFactorEnabled = true;
  await user.save({ validateBeforeSave: false });
  await logRequestActivity(req, { action: 'auth.2fa_enabled', entityType: 'user', entityId: user._id, summary: 'Enabled two-factor authentication.' });
  res.json({ success: true, message: 'Two-factor authentication enabled' });
});

export const disableTwoFactor = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+twoFactorSecret');
  if (!user?.twoFactorEnabled) throw badRequest('Two-factor authentication is not enabled');
  if (!verifyTotp(user.twoFactorSecret, String(req.body.code || ''))) throw badRequest('That authenticator code is invalid');
  await User.findByIdAndUpdate(req.user._id, { $set: { twoFactorEnabled: false, twoFactorSecret: undefined } });
  await logRequestActivity(req, { action: 'auth.2fa_disabled', entityType: 'user', entityId: user._id, summary: 'Disabled two-factor authentication.' });
  res.json({ success: true, message: 'Two-factor authentication disabled' });
});
