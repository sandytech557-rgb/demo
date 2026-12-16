import os from 'node:os';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import mongoose from 'mongoose';
import { appCache } from './cache.js';

const MAX_LATENCY_SAMPLES = 2000;
const latenciesMs = [];
let totalRequests = 0;
let totalErrors = 0;
let failedRegistrations = 0;
let dbConnectionFailures = 0;
let activeInFlight = 0;
const statusBuckets = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
const trackedStatusCodes = { 429: 0, 500: 0, 503: 0 };
let lastCpuUsage = process.cpuUsage();
let lastCpuTime = Date.now();

const loopMonitor = monitorEventLoopDelay({ resolution: 20 });
loopMonitor.enable();

export function getEventLoopLagMs() {
  return {
    mean: Math.round((loopMonitor.mean / 1e6) * 100) / 100,
    p99: Math.round((loopMonitor.percentile(99) / 1e6) * 100) / 100,
    max: Math.round((loopMonitor.max / 1e6) * 100) / 100,
  };
}

export function getActiveInFlight() {
  return activeInFlight;
}

export function incrementInFlight() {
  activeInFlight++;
}

export function decrementInFlight() {
  if (activeInFlight > 0) activeInFlight--;
}

export function recordFailedRegistration() {
  failedRegistrations++;
}

export function recordDbConnectionFailure() {
  dbConnectionFailures++;
}

export function recordTrackedStatus(statusCode) {
  if (trackedStatusCodes[statusCode] !== undefined) {
    trackedStatusCodes[statusCode]++;
  }
}

export function metricsMiddleware(req, res, next) {
  if (req.path === '/api/health' || req.path === '/api/metrics') {
    return next();
  }

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    totalRequests++;
    if (res.statusCode >= 500) totalErrors++;
    recordTrackedStatus(res.statusCode);

    const bucket = `${Math.floor(res.statusCode / 100)}xx`;
    if (statusBuckets[bucket] !== undefined) statusBuckets[bucket]++;

    if (latenciesMs.length >= MAX_LATENCY_SAMPLES) {
      latenciesMs.shift();
    }
    latenciesMs.push(durationMs);
  });

  next();
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 100) / 100;
}

export async function getSystemMetrics() {
  const sorted = [...latenciesMs].sort((a, b) => a - b);
  const avg = sorted.length > 0 ? Math.round((sorted.reduce((a, b) => a + b, 0) / sorted.length) * 100) / 100 : 0;

  const now = Date.now();
  const elapsedMs = Math.max(1, now - lastCpuTime);
  const currentCpu = process.cpuUsage(lastCpuUsage);
  const cpuPercent =
    Math.round((((currentCpu.user + currentCpu.system) / 1000) / (elapsedMs * os.cpus().length)) * 1000) / 10;
  lastCpuUsage = process.cpuUsage();
  lastCpuTime = now;

  const mem = process.memoryUsage();
  const readyStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];

  let opcounters = null;
  let connections = null;
  try {
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      const status = await mongoose.connection.db.admin().command({ serverStatus: 1 });
      if (status?.opcounters) {
        opcounters = {
          insert: status.opcounters.insert || 0,
          query: status.opcounters.query || 0,
          update: status.opcounters.update || 0,
          delete: status.opcounters.delete || 0,
          command: status.opcounters.command || 0,
        };
      }
      if (status?.connections) {
        connections = {
          current: status.connections.current || 0,
          available: status.connections.available || 0,
        };
      }
    }
  } catch {
    // Atlas M0 shared tier may restrict serverStatus admin command; safely ignored
  }

  return {
    pid: process.pid,
    uptimeSeconds: Math.round(process.uptime()),
    cpu: {
      cores: os.cpus().length,
      loadAvg1m: Math.round(os.loadavg()[0] * 100) / 100,
      processCpuPercent: cpuPercent,
      eventLoopLagMs: getEventLoopLagMs(),
    },
    memoryMB: {
      rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
      heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      heapTotal: Math.round((mem.heapTotal / 1024 / 1024) * 10) / 10,
    },
    database: {
      state: readyStates[mongoose.connection.readyState] || 'unknown',
      host: mongoose.connection.host || null,
      name: mongoose.connection.name || null,
      connectionFailures: dbConnectionFailures,
      connections,
      opcounters,
    },
    api: {
      activeInFlight,
      totalRequests,
      totalErrors,
      failedRegistrations,
      errorRatePercent: totalRequests > 0 ? Math.round((totalErrors / totalRequests) * 10000) / 100 : 0,
      statusBuckets,
      trackedErrors: {
        http429: trackedStatusCodes[429],
        http500: trackedStatusCodes[500],
        http503: trackedStatusCodes[503],
      },
      latencyMs: {
        samples: sorted.length,
        avg,
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        p99: percentile(sorted, 99),
      },
    },
    cache: appCache.getStats(),
  };
}
