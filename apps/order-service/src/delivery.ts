import type { OrderEvent } from "./types.js";
import { logger } from "./logger.js";
export type DeliveryStatus = "accepted" | "duplicate" | "failed";
export interface DeliveryOptions { baseUrl: string; maxRetries: number; retryDelayMs: number; fetchImpl?: typeof fetch; sleep?: (milliseconds: number) => Promise<void>; }

function retryAfterMilliseconds(response: Response, now = Date.now()): number | undefined {
  const value = response.headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

export async function deliverEvent(event: OrderEvent, options: DeliveryOptions): Promise<DeliveryStatus> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((milliseconds) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    const attemptNumber = attempt + 1;
    let backoffMs = options.retryDelayMs * 2 ** attempt;
    try {
      const response = await fetchImpl(new URL("/events", options.baseUrl), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event), signal: AbortSignal.timeout(5000) });
      if (response.status === 201) { logger.debug({ eventId: event.event_id, attempt: attemptNumber, result: "accepted" }, "event delivered"); return "accepted"; }
      if (response.status === 200) { logger.debug({ eventId: event.event_id, attempt: attemptNumber, result: "duplicate" }, "event delivered"); return "duplicate"; }
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable) {
        logger.warn({ eventId: event.event_id, attempt: attemptNumber, statusCode: response.status, retrying: false }, "event delivery rejected permanently");
        return "failed";
      }
      if (response.status === 429) backoffMs = retryAfterMilliseconds(response) ?? backoffMs;
      const retrying = attempt < options.maxRetries;
      logger.warn({ eventId: event.event_id, attempt: attemptNumber, statusCode: response.status, retrying, backoffMs: retrying ? backoffMs : undefined }, "event delivery failed");
      if (!retrying) return "failed";
    } catch (error) {
      const retrying = attempt < options.maxRetries;
      logger.warn({ err: error, eventId: event.event_id, attempt: attemptNumber, retrying, backoffMs: retrying ? backoffMs : undefined }, "event delivery transport error");
      if (!retrying) return "failed";
    }
    logger.debug({ eventId: event.event_id, attempt: attemptNumber, backoffMs }, "retrying event delivery");
    await sleep(backoffMs);
  }
  return "failed";
}
