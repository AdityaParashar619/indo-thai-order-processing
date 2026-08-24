import { describe, expect, it, vi } from "vitest";
import { RateLimiter } from "../src/rate-limiter.js";
describe("RateLimiter", () => {
  it("spaces events according to the configured rate", async () => {
    let now = 0;
    const sleep = vi.fn(async (milliseconds: number) => { now += milliseconds; });
    const limiter = new RateLimiter(50, sleep, () => now);
    await limiter.wait(); await limiter.wait(); await limiter.wait();
    expect(sleep.mock.calls).toEqual([[20], [20]]);
  });
  it("rejects invalid rates", () => expect(() => new RateLimiter(0)).toThrow());
});
