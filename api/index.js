import app from '../server/app.js';
import { connectDB, isMongoThrottledError } from '../server/db.js';
import { ensureInitialData } from '../server/seed.js';

let bootInitPromise = null;

async function initServerless(req) {
  await connectDB();
  const url = String(req?.url || '');
  const needsSyncSeed = url.startsWith('/api/admin') || url.startsWith('/api/cron');
  if (!bootInitPromise) {
    bootInitPromise = ensureInitialData({ serverlessColdStart: true }).catch((err) => {
      bootInitPromise = null;
      throw err;
    });
  }
  if (needsSyncSeed) {
    await bootInitPromise;
  }
}

function hasSessionTokenHeader(req) {
  const cookieHeader = String(req?.headers?.cookie || '');
  const authHeader = String(req?.headers?.authorization || '');
  return cookieHeader.includes('hacksphere_token=') || authHeader.startsWith('Bearer ');
}

export default async function handler(req, res) {
  try {
    const reqPath = String(req?.url || '').split('?')[0];
    if (req?.method === 'GET' && reqPath === '/api/auth/session' && !hasSessionTokenHeader(req)) {
      res.setHeader('Cache-Control', 'private, no-store');
      return res.status(200).json({ authenticated: false, user: null });
    }
    await initServerless(req);
    return app(req, res);
  } catch (err) {
    if (isMongoThrottledError(err)) {
      res.setHeader('Retry-After', '5');
      return res.status(503).json({ error: 'Database temporarily busy. Please retry shortly.' });
    }
    console.error('[Serverless] Initialization error:', err.message);
    return res.status(500).json({ error: 'Backend initialization error.' });
  }
}
