import type { PrismaClient } from "@/generated/prisma/client";
import { getPrismaClient } from "@/shared/db/prisma";

interface MemoryBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(
    key: string,
    nowMs?: number,
  ): RateLimitDecision | Promise<RateLimitDecision>;
}

export interface RateLimitStore {
  consume(params: {
    key: string;
    windowMs: number;
    maxRequests: number;
    nowMs: number;
  }): Promise<RateLimitDecision>;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
}): RateLimiter {
  const buckets = new Map<string, MemoryBucket>();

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

export function createStoreRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  store: RateLimitStore;
}): RateLimiter {
  return {
    async check(key: string, nowMs = Date.now()) {
      return options.store.consume({
        key,
        windowMs: options.windowMs,
        maxRequests: options.maxRequests,
        nowMs,
      });
    },
  };
}

export function createPrismaRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  db?: PrismaClient;
}): RateLimiter {
  const store: RateLimitStore = {
    async consume({ key, windowMs, maxRequests, nowMs }) {
      const prisma = options.db ?? getPrismaClient();
      const now = new Date(nowMs);
      const nextResetAt = new Date(nowMs + windowMs);

      return prisma.$transaction(async (tx) => {
        const existing = await tx.rateLimitBucket.findUnique({
          where: { key },
        });

        if (!existing || existing.resetAt.getTime() <= nowMs) {
          await tx.rateLimitBucket.upsert({
            where: { key },
            update: {
              count: 1,
              resetAt: nextResetAt,
            },
            create: {
              key,
              count: 1,
              resetAt: nextResetAt,
            },
          });
          return { allowed: true, retryAfterSeconds: 0 };
        }

        if (existing.count >= maxRequests) {
          const retryAfterSeconds = Math.max(
            1,
            Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000),
          );
          return { allowed: false, retryAfterSeconds };
        }

        await tx.rateLimitBucket.update({
          where: { key },
          data: {
            count: { increment: 1 },
          },
        });

        return { allowed: true, retryAfterSeconds: 0 };
      });
    },
  };

  return createStoreRateLimiter({
    windowMs: options.windowMs,
    maxRequests: options.maxRequests,
    store,
  });
}

export function createDistributedRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
}): RateLimiter {
  const memoryFallback = createRateLimiter(options);
  let prismaLimiter: RateLimiter | null = null;

  return {
    async check(key: string, nowMs = Date.now()) {
      if (!process.env.DATABASE_URL) {
        return memoryFallback.check(key, nowMs);
      }

      if (!prismaLimiter) {
        prismaLimiter = createPrismaRateLimiter(options);
      }

      try {
        return await prismaLimiter.check(key, nowMs);
      } catch (error) {
        console.warn(
          "[RATE_LIMIT_DB_FALLBACK]",
          error instanceof Error ? error.message : "unknown",
        );
        return memoryFallback.check(key, nowMs);
      }
    },
  };
}
