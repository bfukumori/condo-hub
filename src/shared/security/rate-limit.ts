interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimiter {
  check(
    key: string,
    nowMs?: number,
  ): { allowed: boolean; retryAfterSeconds: number };
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
}): RateLimiter {
  const buckets = new Map<string, RateLimitBucket>();

  return {
    check(key: string, nowMs = Date.now()) {
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= nowMs) {
        buckets.set(key, {
          count: 1,
          resetAt: nowMs + options.windowMs,
        });
        return { allowed: true, retryAfterSeconds: 0 };
      }

      if (existing.count >= options.maxRequests) {
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((existing.resetAt - nowMs) / 1000),
        );
        return { allowed: false, retryAfterSeconds };
      }

      existing.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
  };
}
