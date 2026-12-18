import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { appCache } from '../utils/cache.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'hacksphere-dev-jwt-secret-change-in-prod';
if ((process.env.VERCEL_ENV === 'production' || process.env.NODE_ENV === 'production') && !process.env.JWT_SECRET) {
  console.warn('[Security] JWT_SECRET environment variable is not set in production! Set a high-entropy secret immediately.');
}
export const SESSION_COOKIE_NAME = 'hs_session';

export function isHttpsRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || req?.protocol || '').split(',')[0].trim();
  return proto === 'https' || process.env.NODE_ENV === 'production';
}

export function getCookieOptions(req, maxAge = 7 * 24 * 60 * 60 * 1000) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: isHttpsRequest(req),
    maxAge,
  };
}

function extractToken(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof cookieToken === 'string' && cookieToken.trim() ? cookieToken.trim() : null;
}

export function signToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function invalidateUserAuthCache(userId) {
  appCache.invalidatePrefix(`auth:user:${userId}`);
}

export async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    const decoded = jwt.verify(token, JWT_SECRET);
    const { value: user } = await appCache.getOrSet(`auth:user:${decoded.id}`, 15_000, async () =>
      User.findById(decoded.id).select('-passwordHash').lean()
    );
    if (!user) {
      return res.status(401).json({ error: 'Account not found. Please log in again.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = jwt.verify(token, JWT_SECRET);
      const { value: user } = await appCache.getOrSet(`auth:user:${decoded.id}`, 15_000, async () =>
        User.findById(decoded.id).select('-passwordHash').lean()
      );
      if (user) req.user = user;
    }
  } catch {
    // Optional auth ignores invalid tokens
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin privileges required.' });
  }
  next();
}
