import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { unauthorized, forbidden } from '../utils/ApiError.js';
import { ROLE_RANK } from '../utils/constants.js';

export function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, workspace: String(user.workspace || user._id) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

const cookieSecure = env.isProd && process.env.COOKIE_SECURE !== 'false';
const cookieSameSite = process.env.COOKIE_SAME_SITE || (cookieSecure ? 'none' : 'lax');

export function setAuthCookie(res, token) {
  res.cookie(env.cookieName, token, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(env.cookieName, {
    httpOnly: true,
    sameSite: cookieSameSite,
    secure: cookieSecure,
    path: '/',
  });
}

export const protect = asyncHandler(async (req, _res, next) => {
  let token = req.cookies?.[env.cookieName];
  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch {
    throw unauthorized('Your session expired. Please sign in again.');
  }

  const user = await User.findById(payload.sub).lean();
  if (!user || !user.isActive) throw unauthorized('This account is not active.');
  req.user = user;
  req.workspaceId = user.workspace || user._id;
  next();
});

/** Require a minimum role rank, e.g. requireRole('manager'). */
export function requireRole(...roles) {
  return (req, _res, next) => {
    const rank = ROLE_RANK[req.user?.role] || 0;
    const minimum = Math.min(...roles.map((role) => ROLE_RANK[role] || 99));
    if (rank < minimum) return next(forbidden('Your role does not allow this action.'));
    next();
  };
}

export const requireOwnerOrAdmin = requireRole('admin');

/** Only the workspace owner can perform account-critical operations. */
export function requireOwner(req, _res, next) {
  if (req.user?.role !== 'owner') return next(forbidden('Only the workspace owner can do that.'));
  next();
}
