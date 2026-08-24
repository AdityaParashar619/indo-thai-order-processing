import { describe, expect, it } from "vitest";
import { PositionEngine } from "../src/services/position-engine.js";
import type { OrderEvent } from "../src/types/order-event.js";
const event = (overrides: Partial<OrderEvent> = {}): OrderEvent => ({ event_id: "evt-1", symbol: "RELIANCE", transaction_type: "BUY", quantity: 100, ...overrides });
describe("PositionEngine", () => {
  it("BUY increases position", () => { const engine = new PositionEngine(); engine.process(event()); expect(engine.snapshot()).toEqual({ RELIANCE: 100 }); });
  it("SELL creates a negative position", () => { const engine = new PositionEngine(); engine.process(event({ transaction_type: "SELL" })); expect(engine.snapshot()).toEqual({ RELIANCE: -100 }); });
  it("keeps symbols independent", () => { const engine = new PositionEngine(); engine.process(event()); engine.process(event({ event_id: "evt-2", symbol: "TCS", quantity: 40 })); expect(engine.snapshot()).toEqual({ RELIANCE: 100, TCS: 40 }); });
  it("retains a zero-position symbol", () => { const engine = new PositionEngine(); engine.process(event()); engine.process(event({ event_id: "evt-2", transaction_type: "SELL" })); expect(engine.snapshot()).toEqual({ RELIANCE: 0 }); });
  it("combines BUY and SELL", () => { const engine = new PositionEngine(); engine.process(event()); engine.process(event({ event_id: "evt-2", transaction_type: "SELL", quantity: 25 })); expect(engine.snapshot().RELIANCE).toBe(75); });
  it("ignores an identical duplicate", () => { const engine = new PositionEngine(); engine.process(event()); expect(engine.process(event()).status).toBe("duplicate"); expect(engine.snapshot().RELIANCE).toBe(100); });
  it("first valid event wins when payload differs", () => { const engine = new PositionEngine(); engine.process(event()); engine.process(event({ symbol: "TCS", transaction_type: "SELL", quantity: 900 })); expect(engine.snapshot()).toEqual({ RELIANCE: 100 }); });
  it("preserves symbol case", () => { const engine = new PositionEngine(); engine.process(event({ symbol: "Reliance" })); expect(engine.snapshot()).toEqual({ Reliance: 100 }); });
  it("returns an isolated snapshot", () => { const engine = new PositionEngine(); engine.process(event()); const snapshot = engine.snapshot(); snapshot.RELIANCE = 0; expect(engine.snapshot().RELIANCE).toBe(100); });
});
