import type { OrderEvent } from "./types.js";
export type DeliveryStatus = "accepted" | "duplicate" | "failed";
export interface DeliveryOptions { baseUrl: string; maxRetries: number; retryDelayMs: number; fetchImpl?: typeof fetch; sleep?: (milliseconds: number) => Promise<void>; }
export async function deliverEvent(event: OrderEvent, options: DeliveryOptions): Promise<DeliveryStatus> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((milliseconds) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds)));
  for (let attempt = 0; attempt <= options.maxRetries; attempt += 1) {
    try {
      const response = await fetchImpl(new URL("/events", options.baseUrl), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event), signal: AbortSignal.timeout(5000) });
      if (response.status === 201) return "accepted";
      if (response.status === 200) return "duplicate";
      if (response.status >= 400 && response.status < 500) return "failed";
      if (attempt === options.maxRetries) return "failed";
    } catch {
      if (attempt === options.maxRetries) return "failed";
    }
    await sleep(options.retryDelayMs * 2 ** attempt);
  }
  return "failed";
}
