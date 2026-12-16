const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function cleanValue(val, depth = 0) {
  if (depth > 8 || val === null || val === undefined) return val;
  if (Array.isArray(val)) {
    return val.map((item) => cleanValue(item, depth + 1));
  }
  if (typeof val === 'object' && !(val instanceof Date)) {
    const clean = {};
    for (const [k, v] of Object.entries(val)) {
      // Strip MongoDB operator keys ($gt, $ne, $where, etc.), dotted paths, and prototype keys
      if (k.startsWith('$') || k.includes('.') || FORBIDDEN_KEYS.has(k)) {
        continue;
      }
      clean[k] = cleanValue(v, depth + 1);
    }
    return clean;
  }
  return val;
}

export function sanitizeNoSqlMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = cleanValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = cleanValue(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    // Express 5/4 req.query is an object whose keys can be sanitized in-place
    const cleaned = cleanValue(req.query);
    for (const key of Object.keys(req.query)) {
      if (!(key in cleaned)) {
        delete req.query[key];
      } else {
        req.query[key] = cleaned[key];
      }
    }
  }
  next();
}

export function noCachePrivate(_req, res, next) {
  res.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
  next();
}
