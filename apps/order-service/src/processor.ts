import { createReadStream } from "node:fs";
import { parse } from "csv-parse";
import { parseCsvEvent } from "./csv-event.js";
import { logger } from "./logger.js";
import type { OrderEvent, ProcessingSummary } from "./types.js";
export interface ProcessorDependencies { wait: () => Promise<void>; deliver: (event: OrderEvent) => Promise<"accepted" | "duplicate" | "failed">; onProgress?: (summary: Readonly<ProcessingSummary>) => Promise<void> | void; }
export async function processCsv(inputPath: string, dependencies: ProcessorDependencies): Promise<ProcessingSummary> {
  const startedAt = Date.now();
  const summary: ProcessingSummary = { totalRows: 0, accepted: 0, rejected: 0, delivered: 0, duplicates: 0, permanentlyFailed: 0, elapsedMs: 0 };
  const records = createReadStream(inputPath).pipe(parse({ columns: true, bom: true, skip_empty_lines: true, relax_column_count: true }));
  for await (const row of records) {
    summary.totalRows += 1;
    const parsed = parseCsvEvent(row);
    if (!parsed.success) { summary.rejected += 1; logger.warn({ rowNumber: summary.totalRows, reasons: parsed.reasons }, "CSV row rejected"); await dependencies.onProgress?.(summary); continue; }
    summary.accepted += 1;
    await dependencies.wait();
    const status = await dependencies.deliver(parsed.event);
    if (status === "accepted") summary.delivered += 1;
    else if (status === "duplicate") { summary.delivered += 1; summary.duplicates += 1; }
    else summary.permanentlyFailed += 1;
    await dependencies.onProgress?.(summary);
  }
  summary.elapsedMs = Date.now() - startedAt;
  logger.info(summary, "input processing complete");
  return summary;
}
