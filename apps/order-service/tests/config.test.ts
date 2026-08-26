import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("order service configuration", () => {
  it("does not invent an expected row count when unset", () => {
    expect(parseConfig({ NODE_ENV: "test" }).EXPECTED_TOTAL_ROWS).toBeUndefined();
  });

  it("accepts an explicitly configured expected row count", () => {
    expect(parseConfig({ NODE_ENV: "test", EXPECTED_TOTAL_ROWS: "1000" }).EXPECTED_TOTAL_ROWS).toBe(1000);
  });

  it("fails fast for invalid configuration", () => expect(() => parseConfig({ MAX_EVENTS_PER_SECOND: "0" })).toThrow("Invalid environment configuration"));
});
