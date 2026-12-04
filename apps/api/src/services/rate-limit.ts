/**
 * Fixed-window in-memory limiter for public, unauthenticated endpoints.
 *
 * A single API instance is the Phase 1-3 deployment shape (modular monolith +
 * worker pool). If the API is ever horizontally scaled, move this to Redis or
 * a Postgres table; the interface is deliberately small so that is a drop-in
 * change. Authenticated endpoints are protected by session + RBAC instead.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export class FixedWindowLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private lastSweep = Date.now();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  check(key: string, now = Date.now()): RateLimitResult {
    this.sweep(now);
    const existing = this.buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return { allowed: true, remaining: this.limit - 1, retryAfterSeconds: 0 };
    }
    if (existing.count >= this.limit) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      };
    }
    existing.count += 1;
    return {
      allowed: true,
      remaining: this.limit - existing.count,
      retryAfterSeconds: 0,
    };
  }

  /** Test/ops hook: clears every window. */
  reset(): void {
    this.buckets.clear();
  }

  /** Keeps memory bounded without a timer, so shutdown stays trivial. */
  private sweep(now: number): void {
    if (now - this.lastSweep < this.windowMs) return;
    this.lastSweep = now;
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}

/** 20 submissions per IP per 10 minutes: enough for a family, hostile to spam. */
export const leadLimiter = new FixedWindowLimiter(20, 10 * 60 * 1000);
