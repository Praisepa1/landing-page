/**
 * Simple sliding-window rate limiter keyed by admin user ID.
 * Pure TypeScript (no @/ aliases, no next/* imports) so `node --test` runs directly.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRateLimiter(options?: {
  maxRequests?: number;
  windowMs?: number;
  now?: () => number;
}) {
  const maxRequests = options?.maxRequests ?? 20;
  const windowMs = options?.windowMs ?? 60_000;
  const now = options?.now ?? (() => Date.now());
  const hits = new Map<string, number[]>();

  return {
    check(key: string): RateLimitResult {
      const currentMs = now();
      const cutoff = currentMs - windowMs;
      const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

      if (recent.length >= maxRequests) {
        const oldest = recent[0] ?? currentMs;
        const retryAfterMs = Math.max(1000, oldest + windowMs - currentMs);
        hits.set(key, recent);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      recent.push(currentMs);
      hits.set(key, recent);
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - recent.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      hits.clear();
    },
  };
}
