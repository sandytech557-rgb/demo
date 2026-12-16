import app from '../server/app.js';
import { connectDB, isMongoThrottledError } from '../server/db.js';
import { ensureInitialData } from '../server/seed.js';

let bootInitPromise = null;

async function initServerless() {
  await connectDB();
  if (!bootInitPromise) {
    bootInitPromise = ensureInitialData({ serverlessColdStart: true }).catch((err) => {
      bootInitPromise = null;
      throw err;
    });
  }
  await bootInitPromise;
}

export default async function handler(req, res) {
  try {
    await initServerless();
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
