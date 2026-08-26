import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
const valid = { event_id: "evt-1", symbol: "RELIANCE", transaction_type: "BUY", quantity: 100 };
describe("position service API", () => {
  it.each(["BUY", "SELL"])("accepts %s", async (transaction_type) => { expect((await request(createApp()).post("/events").send({ ...valid, transaction_type })).status).toBe(201); });
  it.each(["buy", "sell", "HOLD"])("rejects transaction type %s", async (transaction_type) => { expect((await request(createApp()).post("/events").send({ ...valid, transaction_type })).status).toBe(400); });
  it.each([0, -1, 1.5, "50", "", null])("rejects invalid quantity %j", async (quantity) => { expect((await request(createApp()).post("/events").send({ ...valid, quantity })).status).toBe(400); });
  it("rejects missing quantity", async () => { const { quantity: omitted, ...body } = valid; void omitted; expect((await request(createApp()).post("/events").send(body)).status).toBe(400); });
  it.each(["", "   "])("rejects blank event_id %j", async (event_id) => { expect((await request(createApp()).post("/events").send({ ...valid, event_id })).status).toBe(400); });
  it("rejects missing event_id", async () => { const { event_id: omitted, ...body } = valid; void omitted; expect((await request(createApp()).post("/events").send(body)).status).toBe(400); });
  it.each(["", "   "])("rejects blank symbol %j", async (symbol) => { expect((await request(createApp()).post("/events").send({ ...valid, symbol })).status).toBe(400); });
  it("rejects missing symbol", async () => { const { symbol: omitted, ...body } = valid; void omitted; expect((await request(createApp()).post("/events").send(body)).status).toBe(400); });
  it("invalid event does not reserve its ID", async () => { const app = createApp(); await request(app).post("/events").send({ ...valid, transaction_type: "HOLD" }); expect((await request(app).post("/events").send(valid)).status).toBe(201); });
  it("returns 200 for a valid duplicate", async () => { const app = createApp(); await request(app).post("/events").send(valid); const response = await request(app).post("/events").send({ ...valid, symbol: "TCS" }); expect(response.status).toBe(200); expect(response.body.status).toBe("duplicate"); });
  it("returns positions directly", async () => { const app = createApp(); await request(app).post("/events").send(valid); expect((await request(app).get("/position")).body).toEqual({ RELIANCE: 100 }); });
  it("rejects malformed JSON", async () => { expect((await request(createApp()).post("/events").set("content-type", "application/json").send("{")).status).toBe(400); });
  it("disables Express fingerprint", async () => { expect((await request(createApp()).get("/health")).headers["x-powered-by"]).toBeUndefined(); });
  it("returns cheap service health metadata", async () => {
    const response = await request(createApp()).get("/health").expect(200);
    expect(response.body).toMatchObject({ status: "ok", service: "position-service" });
    expect(response.body.uptime_seconds).toEqual(expect.any(Number));
  });
  it("accepts valid processing telemetry", async () => { const app = createApp(); const processing = { state: "running", totalRows: 10, expectedRows: 1000, accepted: 10, rejected: 0, delivered: 10, duplicates: 0, permanentlyFailed: 0, elapsedMs: 200, updatedAt: new Date().toISOString() }; expect((await request(app).post("/processing").send(processing)).status).toBe(202); expect((await request(app).get("/stats")).body.processing).toEqual(processing); });
  it("rejects malformed processing telemetry", async () => { expect((await request(createApp()).post("/processing").send({ state: "running", totalRows: -1 })).status).toBe(400); });
  it("rejects oversized JSON bodies", async () => { const response = await request(createApp()).post("/events").send({ ...valid, padding: "x".repeat(40_000) }); expect(response.status).toBe(413); });
  it("preserves lowercase and surrounding symbol whitespace exactly", async () => {
    const app = createApp();
    await request(app).post("/events").send({ ...valid, event_id: " evt-spaced ", symbol: " Reliance " }).expect(201);
    await request(app).post("/events").send({ ...valid, event_id: "evt-lower", symbol: "reliance" }).expect(201);
    expect((await request(app).get("/position")).body).toEqual({ " Reliance ": 100, reliance: 100 });
  });
  it("handles concurrent unique updates without lost writes", async () => {
    const app = createApp();
    await Promise.all(Array.from({ length: 100 }, (_, index) => request(app).post("/events").send({ ...valid, event_id: "evt-concurrent-" + index, quantity: 1 }).expect(201)));
    expect((await request(app).get("/position")).body).toEqual({ RELIANCE: 100 });
  });
  it("applies only one concurrent delivery for the same event ID", async () => {
    const app = createApp();
    const responses = await Promise.all(Array.from({ length: 100 }, () => request(app).post("/events").send({ ...valid, event_id: "evt-concurrent-duplicate" })));
    expect(responses.filter((response) => response.status === 201)).toHaveLength(1);
    expect(responses.filter((response) => response.status === 200)).toHaveLength(99);
    expect((await request(app).get("/position")).body).toEqual({ RELIANCE: 100 });
  });
});
