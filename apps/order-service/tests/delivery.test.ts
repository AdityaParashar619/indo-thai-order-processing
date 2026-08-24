import { describe, expect, it, vi } from "vitest";
import { deliverEvent } from "../src/delivery.js";
const event = { event_id: "evt-1", symbol: "TCS", transaction_type: "BUY" as const, quantity: 10 };
describe("deliverEvent", () => {
  it("returns accepted for 201", async () => expect(await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 0, retryDelayMs: 0, fetchImpl: vi.fn(async () => new Response(null, { status: 201 })) })).toBe("accepted"));
  it("returns duplicate for 200", async () => expect(await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 0, retryDelayMs: 0, fetchImpl: vi.fn(async () => new Response(null, { status: 200 })) })).toBe("duplicate"));
  it("does not retry a permanent 4xx", async () => { const fetchImpl = vi.fn(async () => new Response(null, { status: 400 })); expect(await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 3, retryDelayMs: 0, fetchImpl })).toBe("failed"); expect(fetchImpl).toHaveBeenCalledOnce(); });
  it("retries transient failures", async () => { const fetchImpl = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(new Response(null, { status: 201 })); expect(await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 1, retryDelayMs: 0, fetchImpl, sleep: async () => undefined })).toBe("accepted"); expect(fetchImpl).toHaveBeenCalledTimes(2); });
  it("returns failed after retry exhaustion", async () => { const fetchImpl = vi.fn(async () => new Response(null, { status: 503 })); expect(await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 2, retryDelayMs: 0, fetchImpl, sleep: async () => undefined })).toBe("failed"); expect(fetchImpl).toHaveBeenCalledTimes(3); });
  it("does not retry rate-limit responses classified as permanent 4xx", async () => { const fetchImpl = vi.fn(async () => new Response(null, { status: 429 })); await deliverEvent(event, { baseUrl: "http://localhost", maxRetries: 2, retryDelayMs: 0, fetchImpl }); expect(fetchImpl).toHaveBeenCalledOnce(); });
});
