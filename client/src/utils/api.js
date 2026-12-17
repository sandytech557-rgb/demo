const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const clientCache = new Map();
const inFlightRequests = new Map();
const CACHE_TTL_MS = 30_000;
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

export function getGoogleAuthUrl(nextPath = '/') {
  return `${API_BASE}/auth/google?next=${encodeURIComponent(nextPath || '/')}`;
}

export function getToken() {
  return localStorage.getItem('hacksphere_token') || '';
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('hacksphere_token', token);
  } else {
    localStorage.removeItem('hacksphere_token');
  }
  clientCache.clear();
}

export function clearClientCache() {
  clientCache.clear();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function friendlyStatusError(status, serverError) {
  if (serverError) return serverError;
  if (status === 429) return 'Too many requests in a short window. Please wait a moment and try again.';
  if (status === 503) return 'Server is experiencing high traffic. Please retry in a few seconds.';
  if (status === 401) return 'Your session expired. Please log in again.';
  return `Request failed (${status}). Please try again.`;
}

export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const isCacheableGet = method === 'GET' && path.startsWith('/hackathons');
  const cacheKey = `${token ? 'auth' : 'anon'}:${path}`;

  if (isCacheableGet) {
    const cached = clientCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }
  } else if (method !== 'GET') {
    clientCache.clear();
  }

  const maxAttempts = method === 'GET' ? 3 : 1;

  const requestPromise = (async () => {
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(`${API_BASE}${path}`, {
          ...options,
          method,
          headers,
          credentials: 'include',
          signal: options.signal || (typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(12000) : undefined),
        });

        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          if (isCacheableGet) {
            clientCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });
          }
          return data;
        }

        if (method === 'GET' && RETRYABLE_STATUSES.has(res.status) && attempt < maxAttempts) {
          await sleep(250 * attempt * attempt);
          continue;
        }

        throw new Error(friendlyStatusError(res.status, data.error));
      } catch (err) {
        lastError = err;
        const isTransientNetwork = err?.name === 'TypeError' || err?.name === 'TimeoutError';
        if (method === 'GET' && isTransientNetwork && attempt < maxAttempts) {
          await sleep(250 * attempt * attempt);
          continue;
        }
        if (err?.name === 'TimeoutError') {
          throw new Error('Request timed out. Please check your connection and retry.');
        }
        if (err?.name === 'TypeError') {
          throw new Error('Network connection error. Please check your internet and try again.');
        }
        throw err;
      }
    }
    throw lastError || new Error('Request failed.');
  })();

  if (isCacheableGet) {
    inFlightRequests.set(cacheKey, requestPromise);
    try {
      return await requestPromise;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  }

  return requestPromise;
}
