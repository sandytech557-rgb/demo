import express from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Hackathon } from '../models/Hackathon.js';
import { User } from '../models/User.js';
import { Registration } from '../models/Registration.js';
import { handleRouteError } from '../utils/errorHandler.js';

const router = express.Router();

function timingSafeMatch(provided = '', expected = '') {
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * POST /api/webhooks/organizer-registration
 * Marks a student registration as "verified" ONLY when signed by an authorized organizer integration
 * with ORGANIZER_WEBHOOK_SECRET and backed by a non-empty official organizer confirmation referenceId.
 */
router.post('/organizer-registration', async (req, res) => {
  try {
    const webhookSecret = (process.env.ORGANIZER_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      return res.status(503).json({
        error: 'Organizer verification integration is not configured on this server.',
      });
    }

    const providedKey = String(req.headers['x-organizer-secret'] || '').trim();
    if (!timingSafeMatch(providedKey, webhookSecret)) {
      return res.status(401).json({ error: 'Unauthorized organizer webhook signature.' });
    }

    const { hackathonId, userId, email, referenceId, provider = 'organizer_api' } = req.body || {};
    const cleanRef = String(referenceId || '').trim().slice(0, 160);
    if (!cleanRef) {
      return res.status(400).json({ error: 'Official organizer confirmation referenceId is required.' });
    }
    if (!hackathonId || !mongoose.Types.ObjectId.isValid(hackathonId)) {
      return res.status(400).json({ error: 'Valid hackathonId is required.' });
    }

    const hackathon = await Hackathon.findById(hackathonId).select('_id verified').lean();
    if (!hackathon) {
      return res.status(404).json({ error: 'Hackathon not found.' });
    }

    let user = null;
    if (userId && mongoose.Types.ObjectId.isValid(userId)) {
      user = await User.findById(userId).select('_id email').lean();
    } else if (email) {
      user = await User.findOne({ email: String(email).trim().toLowerCase() }).select('_id email').lean();
    }
    if (!user) {
      return res.status(404).json({ error: 'Registered student account not found.' });
    }

    const now = new Date();
    const reg = await Registration.findOneAndUpdate(
      { userId: user._id, hackathonId: hackathon._id },
      {
        $set: {
          status: 'verified',
          progressStage: 'registered',
          needsReview: false,
          registeredAt: now,
          verification: {
            source: 'organizer_webhook',
            referenceId: cleanRef,
            confirmedAt: now,
            provider: String(provider || 'organizer_api').trim().slice(0, 80),
          },
        },
        $setOnInsert: {
          userId: user._id,
          hackathonId: hackathon._id,
        },
      },
      { upsert: true, new: true, runValidators: true }
    ).lean();

    return res.json({
      verified: true,
      registration: reg,
    });
  } catch (err) {
    return handleRouteError(res, err, 'Failed to process organizer verification webhook.');
  }
});

export default router;
