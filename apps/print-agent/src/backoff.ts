export interface BackoffOptions {
  /** First delay in ms (default 1000). */
  baseMs?: number;
  /** Maximum delay in ms (default 30000). */
  maxMs?: number;
  /** Growth factor per attempt (default 2). */
  factor?: number;
  /** Fraction of the delay that is randomised downwards, 0–1 (default 0.3). */
  jitter?: number;
  /** Random source in [0, 1) — injectable for tests. */
  random?: () => number;
}

/**
 * Exponential backoff with jitter: 1 s, 2 s, 4 s … capped at 30 s. Each delay
 * is reduced by a random fraction (up to `jitter`) so that many agents
 * reconnecting after an outage don't hit the server in lockstep.
 */
export class Backoff {
  private attempt = 0;
  private readonly baseMs: number;
  private readonly maxMs: number;
  private readonly factor: number;
  private readonly jitter: number;
  private readonly random: () => number;

  constructor(options: BackoffOptions = {}) {
    this.baseMs = options.baseMs ?? 1000;
    this.maxMs = Math.max(this.baseMs, options.maxMs ?? 30_000);
    this.factor = options.factor ?? 2;
    this.jitter = Math.min(1, Math.max(0, options.jitter ?? 0.3));
    this.random = options.random ?? Math.random;
  }

  /** Number of delays handed out since the last reset. */
  get attempts(): number {
    return this.attempt;
  }

  /** Returns the next delay in ms and advances the attempt counter. */
  next(): number {
    const exp = Math.min(this.maxMs, this.baseMs * Math.pow(this.factor, this.attempt));
    this.attempt = Math.min(this.attempt + 1, 64);
    const delay = exp * (1 - this.jitter * this.random());
    return Math.max(0, Math.round(delay));
  }

  reset(): void {
    this.attempt = 0;
  }
}

/** Promise-based sleep that resolves early when `signal` aborts. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });
}
