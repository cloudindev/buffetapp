import { describe, expect, it } from "vitest";
import { Backoff, sleep } from "../src/backoff.js";

describe("Backoff", () => {
  it("doubles from 1 s up to 30 s without jitter contribution", () => {
    const b = new Backoff({ random: () => 0 });
    const delays = Array.from({ length: 8 }, () => b.next());
    expect(delays).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  });

  it("applies jitter downwards within bounds", () => {
    const b = new Backoff({ random: () => 0.999999, jitter: 0.3 });
    expect(b.next()).toBe(700);
    expect(b.next()).toBe(1400);
    const r = new Backoff();
    for (let i = 0; i < 50; i++) {
      const d = r.next();
      expect(d).toBeGreaterThanOrEqual(700);
      expect(d).toBeLessThanOrEqual(30000);
    }
  });

  it("varies with randomness", () => {
    const b = new Backoff();
    const firsts = new Set(Array.from({ length: 20 }, () => (b.reset(), b.next())));
    expect(firsts.size).toBeGreaterThan(1);
  });

  it("resets to the base delay", () => {
    const b = new Backoff({ random: () => 0 });
    b.next();
    b.next();
    b.next();
    expect(b.attempts).toBe(3);
    b.reset();
    expect(b.next()).toBe(1000);
  });

  it("supports custom base/max", () => {
    const b = new Backoff({ baseMs: 10, maxMs: 50, random: () => 0 });
    expect([b.next(), b.next(), b.next(), b.next(), b.next()]).toEqual([10, 20, 40, 50, 50]);
  });

  it("sleep resolves early on abort", async () => {
    const ac = new AbortController();
    const t0 = Date.now();
    const p = sleep(10_000, ac.signal);
    ac.abort();
    await p;
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
