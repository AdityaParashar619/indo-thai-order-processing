import type { Response } from "express";
export type EventOutcome = "accepted" | "duplicate" | "rejected";
export interface LiveEvent { timestamp: string; event_id?: string; symbol?: string; transaction_type?: string; quantity?: number; outcome: EventOutcome; position?: number; reason?: string; }
export interface ProcessingState { state: "idle" | "running" | "completed" | "failed"; totalRows: number; expectedRows: number | null; accepted: number; rejected: number; delivered: number; duplicates: number; permanentlyFailed: number; elapsedMs: number; updatedAt: string; }
export class ObservabilityStore {
  private readonly clients = new Set<Response>();
  private readonly recentEvents: LiveEvent[] = [];
  private duplicateCount = 0;
  private rejectedCount = 0;
  private processing: ProcessingState = { state: "idle", totalRows: 0, expectedRows: null, accepted: 0, rejected: 0, delivered: 0, duplicates: 0, permanentlyFailed: 0, elapsedMs: 0, updatedAt: new Date().toISOString() };
  addEvent(event: LiveEvent): void { if (event.outcome === "duplicate") this.duplicateCount += 1; if (event.outcome === "rejected") this.rejectedCount += 1; this.recentEvents.unshift(event); if (this.recentEvents.length > 100) this.recentEvents.length = 100; this.broadcast("order-event", event); }
  setProcessing(update: ProcessingState): void { this.processing = update; this.broadcast("processing", update); }
  snapshot(accepted: number, symbols: number) { return { accepted, symbols, duplicates: this.duplicateCount, rejected: this.rejectedCount, processing: this.processing, recentEvents: this.recentEvents }; }
  connect(response: Response): void { response.status(200).set({ "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" }); response.flushHeaders(); response.write("event: connected\ndata: {}\n\n"); this.clients.add(response); response.on("close", () => this.clients.delete(response)); }
  private broadcast(eventName: string, payload: unknown): void { const message = "event: " + eventName + "\ndata: " + JSON.stringify(payload) + "\n\n"; for (const client of this.clients) client.write(message); }
}
