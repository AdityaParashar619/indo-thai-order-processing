import { createServer } from "node:http";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../position-service/src/app.js";
import { deliverEvent } from "../src/delivery.js";
import { processCsv } from "../src/processor.js";
const expected = {
  RELIANCE: 4500, TCS: -3750, HDFCBANK: 3000, ICICIBANK: -2250, INFY: 1500,
  BHARTIARTL: -750, SBIN: 5000, LT: -4250, ITC: 3500, HINDUNILVR: -2750,
  AXISBANK: 2000, KOTAKBANK: -1250, BAJFINANCE: 500, MARUTI: -4750,
  SUNPHARMA: 4000, NTPC: -3250, TATAMOTORS: 2500, TATASTEEL: -1750,
  ADANIENT: 1000, ASIANPAINT: -250,
};
describe("supplied dataset end to end", () => {
  const server = createServer(createApp());
  let baseUrl = "";
  beforeAll(async () => {
    await new Promise<void>((resolveListening) => server.listen(0, "127.0.0.1", resolveListening));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server address unavailable");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => { await new Promise<void>((resolveClosed, reject) => server.close((error) => error ? reject(error) : resolveClosed())); });
  it("processes all 1,000 rows to the expected positions", async () => {
    const summary = await processCsv(resolve(import.meta.dirname, "../../../data/order_updates.csv"), {
      wait: async () => undefined,
      deliver: (event) => deliverEvent(event, { baseUrl, maxRetries: 0, retryDelayMs: 0 }),
    });
    expect(summary).toMatchObject({ totalRows: 1000, accepted: 1000, rejected: 0, delivered: 1000, duplicates: 0, permanentlyFailed: 0 });
    expect(await (await fetch(new URL("/position", baseUrl))).json()).toEqual(expected);
  }, 30_000);
});
