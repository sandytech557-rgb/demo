import express from 'express';
import { Hackathon } from '../models/Hackathon.js';
import { Organizer } from '../models/Organizer.js';
import { Registration } from '../models/Registration.js';
import { User } from '../models/User.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { markExpiredHackathons, syncAllSources } from '../services/syncService.js';
import { normalizeRegistrationDoc } from '../services/registrationService.js';
import { handleRouteError } from '../utils/errorHandler.js';
import {
  createHackathonHandler,
  updateHackathonHandler,
  deleteHackathonHandler,
} from '../controllers/hackathonController.js';

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get('/overview', async (_req, res) => {
  try {
    const [
      totalHackathons,
      verifiedCount,
      featuredCount,
      expiredCount,
      totalStudents,
      totalRegistrations,
      selfReportedRegistrations,
      verifiedRegistrations,
      linkVisits,
      totalOrganizers,
    ] = await Promise.all([
      Hackathon.countDocuments(),
      Hackathon.countDocuments({ verified: true, isArchived: false }),
      Hackathon.countDocuments({ featured: true, isArchived: false }),
      Hackathon.countDocuments({ isArchived: true }),
      User.countDocuments({ role: 'student' }),
      Registration.countDocuments({ status: { $in: ['self_reported', 'verified'] } }),
      Registration.countDocuments({ status: 'self_reported' }),
      Registration.countDocuments({ status: 'verified' }),
      Registration.countDocuments({ status: 'link_visited' }),
      Organizer.countDocuments(),
    ]);

    res.json({
      stats: {
        totalHackathons,
        verifiedCount,
        featuredCount,
        expiredCount,
        totalStudents,
        totalRegistrations,
        selfReportedRegistrations,
        verifiedRegistrations,
        linkVisits,
        totalOrganizers,
      },
    });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.get('/hackathons', async (req, res) => {
  try {
    const { search = '', filter = 'all' } = req.query;
    const query = {};
    if (search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ title: rx }, { organizerName: rx }, { 'location.city': rx }];
    }
    if (filter === 'verified') query.verified = true;
    if (filter === 'unverified') query.verified = false;
    if (filter === 'featured') query.featured = true;
    if (filter === 'expired') query.isArchived = true;
    if (filter === 'active') query.isArchived = false;

    const hackathons = await Hackathon.find(query).sort({ updatedAt: -1 }).limit(150).lean();
    res.json({ hackathons });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.post('/hackathons', createHackathonHandler);
router.put('/hackathons/:id', updateHackathonHandler);
router.delete('/hackathons/:id', deleteHackathonHandler);

router.post('/sync', async (_req, res) => {
  try {
    const report = await syncAllSources();
    res.json({ report });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.post('/expire-sweep', async (_req, res) => {
  try {
    const expiredMarked = await markExpiredHackathons();
    res.json({ expiredMarked });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.get('/registrations', async (_req, res) => {
  try {
    const raw = await Registration.find()
      .populate('userId', 'fullName email collegeName branch currentYear graduationYear city state')
      .populate('hackathonId', 'title organizerName registrationDeadline mode prizePoolDisplay')
      .sort({ updatedAt: -1 })
      .limit(100)
      .maxTimeMS(3500)
      .lean();
    res.json({ registrations: raw.map(normalizeRegistrationDoc) });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.delete('/registrations/:id', async (req, res) => {
  try {
    await Registration.findByIdAndDelete(req.params.id).maxTimeMS(3500);
    res.json({ deleted: true });
  } catch (err) {
    return handleRouteError(res, err, 'Admin operation failed.');
  }
});

router.get('/users', async (req, res) => {
  try {
    const { search = '' } = req.query;
    const query = {};
    if (String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ fullName: rx }, { email: rx }, { collegeName: rx }, { branch: rx }, { city: rx }];
    }
    const users = await User.find(query)
      .select('-passwordHash')
      .sort({ createdAt: -1 })
      .limit(100)
      .maxTimeMS(3500)
      .lean();
    res.json({ users });
  } catch (err) {
    return handleRouteError(res, err, 'Failed to load users.');
  }
});

router.get('/analytics', async (_req, res) => {
  try {
    const [byMode, bySource, byDomain, byBranch] = await Promise.all([
      Hackathon.aggregate([
        { $match: { isArchived: false } },
        { $group: { _id: '$mode', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Hackathon.aggregate([
        { $match: { isArchived: false } },
        { $group: { _id: '$sourcePlatform', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Hackathon.aggregate([
        { $match: { isArchived: false } },
        { $unwind: '$domains' },
        { $group: { _id: '$domains', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      User.aggregate([
        { $match: { role: 'student' } },
        { $group: { _id: '$branch', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
    ]);
    res.json({ byMode, bySource, byDomain, byBranch });
  } catch (err) {
    return handleRouteError(res, err, 'Failed to load analytics.');
  }
});

export default router;
