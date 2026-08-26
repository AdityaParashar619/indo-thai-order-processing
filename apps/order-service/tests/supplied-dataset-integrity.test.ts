import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { resolve } from "node:path";
import { parse } from "csv-parse";
import { describe, expect, it } from "vitest";

const datasetPath = resolve(import.meta.dirname, "../../../data/order_updates.csv");
const expectedSha256 = "75dd23097ab22f79c08ea24cac9c934d5685b1d755e143e8390ac0f91c140f35";

describe("supplied dataset integrity", () => {
  it("matches the original file checksum and expected characteristics", async () => {
    const hash = createHash("sha256");
    await new Promise<void>((resolveHash, reject) => {
      createReadStream(datasetPath).on("data", (chunk) => hash.update(chunk)).on("end", resolveHash).on("error", reject);
    });
    expect(hash.digest("hex")).toBe(expectedSha256);

    let rows = 0;
    let buys = 0;
    let sells = 0;
    const eventIds = new Set<string>();
    const symbols = new Set<string>();
    const records = createReadStream(datasetPath).pipe(parse({ columns: true, bom: true, skip_empty_lines: true }));
    for await (const record of records) {
      const row = record as Record<string, string>;
      rows += 1;
      eventIds.add(row.event_id ?? "");
      symbols.add(row.symbol ?? "");
      if (row.transaction_type === "BUY") buys += 1;
      if (row.transaction_type === "SELL") sells += 1;
    }

    expect({ rows, uniqueEventIds: eventIds.size, buys, sells, symbols: symbols.size }).toEqual({
      rows: 1000, uniqueEventIds: 1000, buys: 500, sells: 500, symbols: 20,
    });
  });
});
