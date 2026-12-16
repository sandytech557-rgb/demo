import express from 'express';
import { searchColleges } from '../services/collegeService.js';
import { handleRouteError } from '../utils/errorHandler.js';

const router = express.Router();

router.get('/search', async (req, res) => {
  try {
    const q = String(req.query.q || '').trim().slice(0, 120);
    const colleges = await searchColleges(q);
    res.set('Cache-Control', 'public, max-age=120, s-maxage=300');
    res.json({ colleges });
  } catch (err) {
    return handleRouteError(res, err, 'Could not search colleges right now.');
  }
});

export default router;
