import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { appCache } from '../utils/cache.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'hacksphere-dev-jwt-secret-change-in-prod';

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
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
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
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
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
