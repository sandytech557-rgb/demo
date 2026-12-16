import express from 'express';
import { syncAllSources } from '../services/syncService.js';
import { appCache } from '../utils/cache.js';

const router = express.Router();

/**
 * GET /api/cron/sync
 * Triggered by Vercel Cron (every 6 hours) or an external scheduler.
 * Protected by CRON_SECRET when configured in environment variables.
 */
router.get('/sync', async (req, res) => {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const authHeader = req.headers.authorization || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized cron invocation.' });
    }
  }

  try {
    const report = await syncAllSources();
    appCache.invalidatePrefix('hackathons:');
    return res.json({
      ok: true,
      message: 'Scheduled hackathon synchronization completed.',
      ...report,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err.message || 'Scheduled synchronization failed.',
    });
  }
});

export default router;
