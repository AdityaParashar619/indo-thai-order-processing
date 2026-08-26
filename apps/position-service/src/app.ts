import express, { type ErrorRequestHandler, type RequestHandler } from "express";
import { processingSchema } from "./schemas/processing-schema.js";
import { ObservabilityStore } from "./services/observability.js";
import { formatValidationErrors, orderEventSchema } from "./schemas/order-event-schema.js";
import { PositionEngine } from "./services/position-engine.js";
import { logger } from "./utils/logger.js";
export function createApp(engine = new PositionEngine(), observability = new ObservabilityStore()) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.post("/events", ((request, response) => {
    const parsed = orderEventSchema.safeParse(request.body);
    if (!parsed.success) { const errors = formatValidationErrors(parsed.error); logger.warn({ errors, eventId: request.body?.event_id, outcome: "rejected" }, "event rejected"); observability.addEvent({ timestamp: new Date().toISOString(), event_id: request.body?.event_id, symbol: request.body?.symbol, transaction_type: request.body?.transaction_type, quantity: request.body?.quantity, outcome: "rejected", reason: errors.map((item) => item.field + ": " + item.message).join("; ") }); response.status(400).json({ status: "rejected", errors }); return; }
    const result = engine.process(parsed.data);
    if (result.status === "duplicate") { logger.debug({ eventId: result.event_id, outcome: "duplicate" }, "duplicate event ignored"); observability.addEvent({ timestamp: new Date().toISOString(), ...parsed.data, outcome: "duplicate" }); response.status(200).json(result); return; }
    logger.debug({ eventId: parsed.data.event_id, outcome: "accepted", symbol: parsed.data.symbol, transactionType: parsed.data.transaction_type, quantity: parsed.data.quantity, position: result.position }, "event accepted");
    observability.addEvent({ timestamp: new Date().toISOString(), ...parsed.data, outcome: "accepted", position: result.position });
    response.status(201).json(result);
  }) satisfies RequestHandler);
  app.get("/position", (_request, response) => response.json(engine.snapshot()));
  app.get("/health", (_request, response) => response.json({ status: "ok", service: "position-service", uptime_seconds: Math.floor(process.uptime()) }));
  app.get("/stats", (_request, response) => { const stats = engine.stats(); response.json(observability.snapshot(stats.accepted, stats.symbols)); });
  app.get("/events/stream", (_request, response) => observability.connect(response));
  app.post("/processing", ((request, response) => {
    const parsed = processingSchema.safeParse(request.body);
    if (!parsed.success) { response.status(400).json({ status: "rejected", errors: formatValidationErrors(parsed.error) }); return; }
    observability.setProcessing(parsed.data); response.status(202).json({ status: "accepted" });
  }) satisfies RequestHandler);
  app.use((_request, response) => response.status(404).json({ status: "not_found" }));
  app.use(((error, _request, response, _next) => {
    if (typeof error === "object" && error !== null && "status" in error && error.status === 413) { response.status(413).json({ status: "rejected", errors: [{ field: "body", message: "Request body exceeds 32kb limit" }] }); return; }
    if (error instanceof SyntaxError) { response.status(400).json({ status: "rejected", errors: [{ field: "body", message: "Malformed JSON request body" }] }); return; }
    logger.error({ err: error }, "unhandled request error"); response.status(500).json({ status: "error", message: "Internal server error" });
  }) satisfies ErrorRequestHandler);
  return app;
}
