export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  now?: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const DEFAULT_MAX_REQUESTS = 10;
const DEFAULT_WINDOW_MS = 60_000;

export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, number[]>();

  check(key: string, options?: RateLimitOptions): RateLimitCheckResult {
    const maxRequests = options?.maxRequests ?? DEFAULT_MAX_REQUESTS;
    const windowMs = options?.windowMs ?? DEFAULT_WINDOW_MS;
    const now = options?.now ?? Date.now();
    const cutoff = now - windowMs;

    const existing = this.buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldestInWindow = recent[0];
      const retryAfterMs = Math.max(oldestInWindow + windowMs - now, 1000);
      this.buckets.set(key, recent);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
      };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      remaining: Math.max(maxRequests - recent.length, 0),
      retryAfterSeconds: 0,
    };
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}

export const analyzerRateLimiter = new InMemoryRateLimiter();
