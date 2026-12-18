import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import compression from 'compression';
import mongoose from 'mongoose';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { connectDB, isMongoThrottledError } from './db.js';
import { apiLimiter, authLimiter } from './middleware/rateLimiter.js';
import { requireAdmin, requireAuth } from './middleware/auth.js';
import { noCachePrivate, sanitizeNoSqlMiddleware } from './middleware/sanitize.js';
import { getSystemMetrics, metricsMiddleware } from './utils/metrics.js';
import { overloadProtectionMiddleware, requestTimeoutMiddleware } from './utils/overloadGuard.js';

import authRoutes from './routes/auth.js';
import hackathonRoutes from './routes/hackathons.js';
import studentRoutes from './routes/student.js';
import locationRoutes from './routes/location.js';
import collegeRoutes from './routes/colleges.js';
import adminRoutes from './routes/admin.js';
import cronRoutes from './routes/cron.js';
import webhookRoutes from './routes/webhooks.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'https:', 'http:'],
        connectSrc: ["'self'", 'https:', 'http:'],
      },
    },
  })
);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173,http://localhost:5001')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const corsMiddleware = cors({
  origin(origin, callback) {
    if (
      !origin ||
      allowedOrigins.includes(origin) ||
      origin.endsWith('.pages.dev') ||
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
    ) {
      return callback(null, true);
    }
    const corsErr = new Error('Origin not allowed by CORS');
    corsErr.status = 403;
    return callback(corsErr);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});

app.use((req, res, next) => {
  if (!req.headers.origin) return next();
  return corsMiddleware(req, res, next);
});

app.use(compression({ threshold: 1024 }));
app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(sanitizeNoSqlMiddleware);
app.use(metricsMiddleware);
app.use(requestTimeoutMiddleware);
app.use(overloadProtectionMiddleware);

app.get('/api/health', (_req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.set('Cache-Control', 'no-store');
  res.status(dbReady ? 200 : 503).json({
    status: dbReady ? 'ok' : 'degraded',
    service: 'hacksphere-api',
    dbConnected: dbReady,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Admin-protected internal telemetry endpoint
app.get('/api/metrics', noCachePrivate, requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const metrics = await getSystemMetrics();
    res.json(metrics);
  } catch (err) {
    next(err);
  }
});

// Ensure standalone processes also reconnect cleanly if the DB pool dropped
app.use('/api', async (_req, _res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }
  try {
    await connectDB();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api', apiLimiter);

app.use('/api/auth', noCachePrivate, authRoutes);
app.use('/api/hackathons', hackathonRoutes);
app.use('/api/student', noCachePrivate, studentRoutes);
app.use('/api/location', locationRoutes);
app.use('/api/colleges', collegeRoutes);
app.use('/api/admin', noCachePrivate, adminRoutes);
app.use('/api/cron', noCachePrivate, cronRoutes);
app.use('/api/webhooks', noCachePrivate, webhookRoutes);

// Serve built React frontend in standalone / single-origin deployments
const clientDist = path.join(__dirname, '..', 'client', 'dist');
const indexPath = path.join(clientDist, 'index.html');
const cachedIndexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath) : null;

if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { maxAge: '7d', etag: true }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    if (cachedIndexHtml) {
      return res.type('html').send(cachedIndexHtml);
    }
    return res.sendFile(indexPath);
  });
}

// Global centralized error handler (never leaks stack traces to users)
app.use((err, _req, res, _next) => {
  if (isMongoThrottledError(err)) {
    res.set('Retry-After', '5');
    return res.status(503).json({
      error: 'Database is currently experiencing high load. Please retry in a few seconds.',
    });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  const status = err?.status && err.status < 500 ? err.status : 500;
  if (status >= 500) {
    console.error('[Unhandled API Error]', err?.message || 'Internal server error');
    return res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  }
  res.status(status).json({ error: err?.message || 'Request failed.' });
});

export default app;
