import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { LoginAttempt } from '../models/LoginAttempt.js';

export function clientIp(req) {
  return ipKeyGenerator(req.ip || req.socket?.remoteAddress || '127.0.0.1');
}

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_API_PER_MIN) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: clientIp,
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_AUTH_PER_15M) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${clientIp(req)}:${String(req.body?.email || '').toLowerCase()}`,
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
  message: { error: 'Too many authentication attempts. Please wait 15 minutes before retrying.' },
});

export const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_WRITE_PER_MIN) || 120,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.user?._id ? `user:${req.user._id}` : clientIp(req)),
  skip: () => process.env.DISABLE_RATE_LIMIT === 'true',
  message: { error: 'Too many write actions in a short time. Please try again in a moment.' },
});

const MAX_FAILED_ATTEMPTS = Number(process.env.AUTH_MAX_FAILED_ATTEMPTS) || 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function loginAttemptKey(req, email) {
  return `${clientIp(req)}:${String(email || '').trim().toLowerCase()}`;
}

export async function checkBruteForceLockout(req, email) {
  try {
    const key = loginAttemptKey(req, email);
    const record = await LoginAttempt.findOne({ key }).maxTimeMS(2000).lean();
    if (!record) return { locked: false };
    if (record.lockedUntil && Date.now() < new Date(record.lockedUntil).getTime()) {
      const retryAfterSec = Math.ceil((new Date(record.lockedUntil).getTime() - Date.now()) / 1000);
      return { locked: true, retryAfterSec };
    }
    return { locked: false };
  } catch {
    return { locked: false };
  }
}

export async function recordLoginFailure(req, email) {
  try {
    const key = loginAttemptKey(req, email);
    const expiresAt = new Date(Date.now() + LOCKOUT_MS);
    const updated = await LoginAttempt.findOneAndUpdate(
      { key },
      { $inc: { count: 1 }, $set: { expiresAt } },
      { upsert: true, new: true, maxTimeMS: 2000 }
    );
    if (updated && updated.count >= MAX_FAILED_ATTEMPTS && !updated.lockedUntil) {
      await LoginAttempt.updateOne(
        { _id: updated._id },
        { $set: { lockedUntil: new Date(Date.now() + LOCKOUT_MS) } }
      );
    }
  } catch {
    // Non-blocking brute force tracking
  }
}

export async function clearLoginFailures(req, email) {
  try {
    await LoginAttempt.deleteOne({ key: loginAttemptKey(req, email) }).maxTimeMS(2000);
  } catch {
    // Non-blocking
  }
}
