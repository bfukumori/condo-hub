import { describe, expect, it } from "vitest";
import {
  createRateLimiter,
  createStoreRateLimiter,
  type RateLimitStore,
} from "../rate-limit";

describe("rate limiters", () => {
  it("enforces maxRequests and resets after window in memory", () => {
    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 2 });

    expect(limiter.check("k1", 1000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(limiter.check("k1", 2000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });

    const blocked = limiter.check("k1", 3000);
    expect(blocked).toEqual({
      allowed: false,
      retryAfterSeconds: 58,
    });

    // Window expired
    expect(limiter.check("k1", 61_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  });

  it("supports async distributed store-backed rate limiting", async () => {
    const storeMap = new Map<string, { count: number; resetAt: number }>();
    const fakeStore: RateLimitStore = {
      async consume({ key, windowMs, maxRequests, nowMs }) {
        const current = storeMap.get(key);
        if (!current || current.resetAt <= nowMs) {
          storeMap.set(key, { count: 1, resetAt: nowMs + windowMs });
          return { allowed: true, retryAfterSeconds: 0 };
        }
        if (current.count >= maxRequests) {
          return {
            allowed: false,
            retryAfterSeconds: Math.max(
              1,
              Math.ceil((current.resetAt - nowMs) / 1000),
            ),
          };
        }
        current.count += 1;
        return { allowed: true, retryAfterSeconds: 0 };
      },
    };

    const limiter = createStoreRateLimiter({
      windowMs: 30_000,
      maxRequests: 2,
      store: fakeStore,
    });

    expect(await limiter.check("user-1", 10_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(await limiter.check("user-1", 11_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(await limiter.check("user-1", 12_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 28,
    });

    // Independent key is unaffected
    expect(await limiter.check("user-2", 12_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
  });
});
