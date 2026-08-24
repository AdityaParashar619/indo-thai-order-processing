import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { processCsv } from "../src/processor.js";
describe("processCsv", () => {
  it("continues after invalid rows and preserves valid-row order", async () => {
    const delivered: string[] = [];
    const summary = await processCsv(resolve(import.meta.dirname, "fixtures/mixed-orders.csv"), { wait: vi.fn(async () => undefined), deliver: vi.fn(async (event) => { delivered.push(event.event_id); return "accepted"; }) });
    expect(delivered).toEqual(["evt-1", "evt-4"]);
    expect(summary).toMatchObject({ totalRows: 4, accepted: 2, rejected: 2, delivered: 2, permanentlyFailed: 0 });
  });
  it("counts duplicates and permanent failures", async () => {
    const statuses = ["duplicate", "failed"] as const;
    const summary = await processCsv(resolve(import.meta.dirname, "fixtures/mixed-orders.csv"), { wait: async () => undefined, deliver: async () => statuses.shift() ?? "failed" });
    expect(summary).toMatchObject({ duplicates: 1, delivered: 1, permanentlyFailed: 1 });
  });
});
