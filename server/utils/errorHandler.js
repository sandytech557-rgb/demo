import { isMongoThrottledError } from '../db.js';

export function handleRouteError(res, err, fallbackMessage = 'An unexpected error occurred. Please try again.') {
  if (isMongoThrottledError(err)) {
    res.set('Retry-After', '5');
    return res.status(503).json({
      error: 'Database is temporarily busy or timed out. Please retry in a few seconds.',
    });
  }
  if (err?.code === 11000) {
    return res.status(409).json({
      error: 'Duplicate record detected. This action has already been completed.',
    });
  }
  if (err?.name === 'ValidationError' || err?.name === 'CastError') {
    return res.status(400).json({
      error: 'Invalid request parameters or payload.',
    });
  }
  const status = err?.status && err.status < 500 ? err.status : 500;
  if (status >= 500) {
    console.error('[API Error]', err?.message || fallbackMessage);
    return res.status(status).json({ error: fallbackMessage });
  }
  return res.status(status).json({
    error: err?.message || fallbackMessage,
  });
}
