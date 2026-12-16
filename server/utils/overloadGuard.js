import {
  decrementInFlight,
  getActiveInFlight,
  getEventLoopLagMs,
  incrementInFlight,
} from './metrics.js';

export function overloadProtectionMiddleware(req, res, next) {
  if (req.path === '/api/health' || req.path === '/api/metrics') {
    return next();
  }

  const maxInFlight = Number(process.env.MAX_INFLIGHT_REQUESTS) || 2500;
  const maxEventLoopLagMs = Number(process.env.MAX_EVENT_LOOP_LAG_MS) || 750;
  const currentInFlight = getActiveInFlight();
  const lag = getEventLoopLagMs();

  if (currentInFlight >= maxInFlight || (currentInFlight > 100 && lag.p99 > maxEventLoopLagMs)) {
    res.set('Retry-After', '3');
    return res.status(503).json({
      error: 'HackSphere is experiencing heavy traffic right now. Please try again in a few seconds.',
    });
  }

  incrementInFlight();
  let decremented = false;
  const cleanup = () => {
    if (!decremented) {
      decremented = true;
      decrementInFlight();
    }
  };
  res.on('finish', cleanup);
  res.on('close', cleanup);
  next();
}

export function requestTimeoutMiddleware(req, res, next) {
  // Longer timeout for admin live sync, tight timeout for standard API requests
  const timeoutMs = req.path.startsWith('/api/admin/sync')
    ? 25_000
    : Number(process.env.REQUEST_TIMEOUT_MS) || 12_000;

  const timer = setTimeout(() => {
    if (!res.headersSent) {
      res.set('Retry-After', '5');
      res.status(503).json({
        error: 'Request timed out under heavy load. Please retry in a moment.',
      });
    }
  }, timeoutMs);

  res.on('finish', () => clearTimeout(timer));
  res.on('close', () => clearTimeout(timer));
  next();
}
