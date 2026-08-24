import type { OrderEvent, ProcessingResult } from "../types/order-event.js";
export class PositionEngine {
  private readonly positions = new Map<string, number>();
  private readonly processedEventIds = new Set<string>();
  process(event: OrderEvent): ProcessingResult {
    // Synchronous critical section: request handlers cannot interleave these operations.
    if (this.processedEventIds.has(event.event_id)) return { status: "duplicate", event_id: event.event_id };
    const delta = event.transaction_type === "BUY" ? event.quantity : -event.quantity;
    const position = (this.positions.get(event.symbol) ?? 0) + delta;
    this.positions.set(event.symbol, position);
    this.processedEventIds.add(event.event_id);
    return { status: "accepted", event_id: event.event_id, symbol: event.symbol, position };
  }
  snapshot(): Record<string, number> { return Object.fromEntries(this.positions); }
  stats(): { accepted: number; symbols: number } { return { accepted: this.processedEventIds.size, symbols: this.positions.size }; }
}
