class TTLCache {
  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
    this.store = new Map();
    this.inFlight = new Map();
    this.stats = { hits: 0, misses: 0, sets: 0, invalidations: 0 };
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      this.stats.misses++;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.stats.misses++;
      return null;
    }
    // Refresh insertion order for LRU behavior
    this.store.delete(key);
    this.store.set(key, entry);
    this.stats.hits++;
    return entry.value;
  }

  set(key, value, ttlMs = 30_000) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
    this.stats.sets++;
  }

  async getOrSet(key, ttlMs, fetcher) {
    const cached = this.get(key);
    if (cached !== null) {
      return { value: cached, hit: true };
    }

    if (this.inFlight.has(key)) {
      const value = await this.inFlight.get(key);
      return { value, hit: true };
    }

    const promise = (async () => {
      try {
        const result = await fetcher();
        this.set(key, result, ttlMs);
        return result;
      } finally {
        this.inFlight.delete(key);
      }
    })();

    this.inFlight.set(key, promise);
    const value = await promise;
    return { value, hit: false };
  }

  invalidatePrefix(prefix) {
    let removed = 0;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
        removed++;
      }
    }
    this.stats.invalidations += removed;
    return removed;
  }

  clear() {
    this.store.clear();
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRatePercent: total > 0 ? Math.round((this.stats.hits / total) * 1000) / 10 : 0,
      invalidations: this.stats.invalidations,
    };
  }
}

export const appCache = new TTLCache(800);

export function invalidateHackathonCaches() {
  appCache.invalidatePrefix('hackathons:');
}
