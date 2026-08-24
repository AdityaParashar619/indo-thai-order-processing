export type Sleep = (milliseconds: number) => Promise<void>;
const defaultSleep: Sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
export class RateLimiter {
  private nextAllowedAt = 0;
  private readonly intervalMs: number;
  constructor(eventsPerSecond: number, private readonly sleep: Sleep = defaultSleep, private readonly now: () => number = Date.now) {
    if (!Number.isInteger(eventsPerSecond) || eventsPerSecond <= 0) throw new Error("eventsPerSecond must be a positive integer");
    this.intervalMs = 1000 / eventsPerSecond;
  }
  async wait(): Promise<void> {
    const current = this.now();
    const delay = Math.max(0, this.nextAllowedAt - current);
    if (delay > 0) await this.sleep(delay);
    this.nextAllowedAt = Math.max(current, this.nextAllowedAt) + this.intervalMs;
  }
}
