import { resolve } from "node:path";
import { config } from "./config.js";
import { deliverEvent } from "./delivery.js";
import { logger } from "./logger.js";
import { processCsv } from "./processor.js";
import { RateLimiter } from "./rate-limiter.js";
const limiter = new RateLimiter(config.MAX_EVENTS_PER_SECOND);
const startedAt = Date.now();
type State = "running" | "completed" | "failed";
async function report(state: State, summary: { totalRows: number; accepted: number; rejected: number; delivered: number; duplicates: number; permanentlyFailed: number; elapsedMs: number }): Promise<void> {
  try {
    await fetch(new URL("/processing", config.POSITION_SERVICE_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...summary, state, expectedRows: config.EXPECTED_TOTAL_ROWS ?? null, elapsedMs: state === "running" ? Date.now() - startedAt : summary.elapsedMs, updatedAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(1000),
    });
  } catch (error) {
    logger.debug({ err: error }, "observability update unavailable");
  }
}
const emptySummary = { totalRows: 0, accepted: 0, rejected: 0, delivered: 0, duplicates: 0, permanentlyFailed: 0, elapsedMs: 0 };
try {
  await report("running", emptySummary);
  const summary = await processCsv(resolve(process.cwd(), config.INPUT_FILE_PATH), {
    wait: () => limiter.wait(),
    deliver: (event) => deliverEvent(event, { baseUrl: config.POSITION_SERVICE_URL, maxRetries: config.DELIVERY_MAX_RETRIES, retryDelayMs: config.DELIVERY_RETRY_DELAY_MS }),
    onProgress: (progress) => progress.totalRows % 10 === 0 ? report("running", progress) : undefined,
  });
  await report("completed", summary);
} catch (error) {
  await report("failed", emptySummary);
  logger.fatal({ err: error }, "order service failed");
  process.exitCode = 1;
}
