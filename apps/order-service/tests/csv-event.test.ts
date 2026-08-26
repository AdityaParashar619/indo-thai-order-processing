import { describe, expect, it } from "vitest";
import { parseCsvEvent } from "../src/csv-event.js";
const row = { event_id: "evt-1", symbol: "RELIANCE", transaction_type: "BUY", quantity: "100" };
describe("parseCsvEvent", () => {
  it("converts a valid raw row", () => expect(parseCsvEvent(row)).toEqual({ success: true, event: { ...row, quantity: 100 } }));
  it.each(["0", "-1", "1.5", "50abc", "", "  "])("rejects quantity %j", (quantity) => expect(parseCsvEvent({ ...row, quantity }).success).toBe(false));
  it.each(["buy", "sell", "HOLD", ""])("rejects transaction type %j", (transaction_type) => expect(parseCsvEvent({ ...row, transaction_type }).success).toBe(false));
  it.each(["", "   "])("rejects blank event ID %j", (event_id) => expect(parseCsvEvent({ ...row, event_id }).success).toBe(false));
  it.each(["", "   "])("rejects blank symbol %j", (symbol) => expect(parseCsvEvent({ ...row, symbol }).success).toBe(false));
  it("rejects integers beyond JavaScript safe range", () => expect(parseCsvEvent({ ...row, quantity: "9007199254740992" }).success).toBe(false));
  it("rejects unexpected CSV columns", () => expect(parseCsvEvent({ ...row, unexpected: "value" }).success).toBe(false));
  it("preserves valid symbol and event ID whitespace", () => {
    expect(parseCsvEvent({ ...row, event_id: " evt-1 ", symbol: " Reliance " })).toEqual({ success: true, event: { ...row, event_id: " evt-1 ", symbol: " Reliance ", quantity: 100 } });
  });
});
