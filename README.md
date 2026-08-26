# Indo Thai SDE Intern Assessment

## Overview

Two independently runnable TypeScript services stream order updates and maintain in-memory net positions. An optional React observability console presents live service state without participating in processing.

## Requirements Implemented

- Incremental CSV processing with Node.js streams and `csv-parse`; the file is never loaded in full.
- Strict validation of every CSV row and every HTTP payload.
- Ordered HTTP delivery throttled to at most 50 events/second by default.
- In-memory positions and first-valid-event-wins idempotency.
- Negative and zero positions, with zero-position symbols retained.
- Structured Pino logs, processing summaries, health/stats endpoints, graceful shutdown, and bounded retries.
- Comprehensive unit, integration, concurrency, dataset-integrity, and end-to-end coverage.

## Architecture

```mermaid
flowchart LR
  CSV[order_updates.csv] -->|stream one row| O[Order Update Service]
  O -->|POST /events, ordered HTTP| P[Position Maintaining Service]
  P --> M[(Map: positions)]
  P --> S[(Set: processed IDs)]
  C[API client] -->|GET /position| P
```

The services communicate over HTTP because it keeps independent processes easy to run, makes success/failure explicit, and requires no external infrastructure. Receiver idempotency makes retries safe. A database is intentionally absent because persistence and restart recovery are non-goals; `Map` and `Set` directly model the required state.

## Position Calculation and Validation

`BUY` adds quantity and `SELL` subtracts it. Negative positions are valid. Symbols are preserved exactly as supplied, including case. Event IDs and symbols must be non-blank strings, transaction type must be exactly `BUY` or `SELL`, and quantity must be a positive integer. CSV quantities are matched against a complete integer pattern before conversion, so values such as `50abc`, decimals, blanks, zero, and negatives are rejected.

## Idempotency and Concurrency

The first **valid** event for an `event_id` wins. Validation occurs before the ID reaches the processed-ID `Set`; invalid events therefore never reserve an ID. Duplicate check, lookup, delta calculation, position mutation, and ID insertion form one synchronous operation with no `await`. Node.js request handlers cannot interleave inside that critical section. `GET /position` returns a new snapshot object from the current `Map`.

## Streaming, Rate Limiting, and Delivery

`fs.createReadStream` is piped through `csv-parse`, and each record is validated and delivered before the next is handled. Runtime is O(n); position/idempotency operations are average O(1). State is O(s + e), where s is symbols and e is accepted unique IDs. CSV buffering does not grow with the entire file, but total memory is not constant because the idempotency set grows.

The default limiter spaces sends by `1000 / MAX_EVENTS_PER_SECOND` milliseconds. Tests inject a no-wait limiter to avoid flaky or slow integration tests. Delivery retries network errors, `429`, and `5xx` responses with bounded exponential backoff; `Retry-After` is honored for `429` when valid. Permanent client errors such as `400` and `422` are not retried. This is at-least-once-like transport behavior, not distributed exactly-once delivery. A response can be lost after processing, but a retry is safe because the receiver ignores the event ID.

## Project Structure

```text
apps/
  order-service/      streaming CSV producer, delivery, limiter, tests
  position-service/   Express API, validation, position engine, tests
  dashboard/          optional React/Tailwind operations console
data/
  order_updates.csv   supplied synthetic dataset (unchanged)
```

## Installation

Prerequisites: Node.js 22+ and npm 10+.

```bash
npm ci
npm run build
npm test
```

Copy `.env.example` values into local service-level `.env` files if defaults need changing. Do not commit `.env`.

| Variable | Default | Purpose |
|---|---:|---|
| `POSITION_SERVICE_PORT` | `4001` | Position HTTP port |
| `POSITION_SERVICE_URL` | `http://localhost:4001` | Producer destination |
| `INPUT_FILE_PATH` | `../../data/order_updates.csv` | CSV path relative to process working directory |
| `MAX_EVENTS_PER_SECOND` | `50` | Producer send ceiling |
| `DELIVERY_MAX_RETRIES` | `3` | Retries after initial attempt |
| `DELIVERY_RETRY_DELAY_MS` | `100` | Initial exponential backoff |
| `EXPECTED_TOTAL_ROWS` | unset | Optional UI progress denominator; does not affect streaming |

## Running Locally

Start both services from one terminal:

```bash
npm run dev
```

This starts Position Service and the dashboard immediately, waits for `GET /health`, and only then starts the one-shot Order Service. At the default 50 events/second, the supplied 1,000-row dataset normally takes about 20 seconds.

Open `http://localhost:5173` for the dashboard. The API remains available at `http://localhost:4001/position`.

Use two terminals from the repository root:

```bash
npm run start:position
npm run start:order
```

The producer exits after processing the configured file; the Position Service remains available.

## API

The machine-readable contract is available in [openapi.yaml](openapi.yaml).

`POST /events`

```bash
curl -X POST http://localhost:4001/events -H "content-type: application/json" -d '{"event_id":"evt-1","symbol":"RELIANCE","transaction_type":"BUY","quantity":100}'
```

New events return HTTP 201:

```json
{"status":"accepted","event_id":"evt-1","symbol":"RELIANCE","position":100}
```

Valid duplicates return HTTP 200 with `{"status":"duplicate","event_id":"evt-1"}`. Invalid bodies return HTTP 400 with field-level errors.

`GET /position` returns the required direct object:

```bash
curl http://localhost:4001/position
```

```json
{"RELIANCE":100,"TCS":-50,"INFY":0}
```

`GET /health` returns readiness, service identity, and uptime. `GET /stats` returns the observability snapshot, and `GET /events/stream` provides live SSE updates. `POST /processing` accepts optional producer progress telemetry and is not required for core position processing.

## Docker

```bash
docker compose up --build
```

Compose waits for the Position Service health check before starting the one-shot producer. Query `http://localhost:4001/position` after producer completion.

## Tests

```bash
npm test
```

The suite covers position calculation, independent symbols, negative/zero positions, snapshot isolation, idempotency with changed payloads, validation boundaries, malformed JSON, continuation after bad CSV rows, order preservation, summaries, throttling, retries, and end-to-end processing through a live ephemeral HTTP server.

## Supplied Dataset Verification

Independent streaming inspection confirmed 1,000 rows, 1,000 unique event IDs, 500 BUY, 500 SELL, and 20 symbols. The end-to-end test expects:

Original CSV SHA-256: `75dd23097ab22f79c08ea24cac9c934d5685b1d755e143e8390ac0f91c140f35`.

```json
{
  "RELIANCE": 4500, "TCS": -3750, "HDFCBANK": 3000,
  "ICICIBANK": -2250, "INFY": 1500, "BHARTIARTL": -750,
  "SBIN": 5000, "LT": -4250, "ITC": 3500, "HINDUNILVR": -2750,
  "AXISBANK": 2000, "KOTAKBANK": -1250, "BAJFINANCE": 500,
  "MARUTI": -4750, "SUNPHARMA": 4000, "NTPC": -3250,
  "TATAMOTORS": 2500, "TATASTEEL": -1750, "ADANIENT": 1000,
  "ASIANPAINT": -250
}
```

## Quick Demo

```bash
npm ci
npm run build
npm test
npm run dev
```

- Dashboard: `http://localhost:5173`
- Position API: `http://localhost:4001/position`
- Health API: `http://localhost:4001/health`

The Order Service exits successfully after the CSV is processed. Position Service and the dashboard remain running until the terminal is stopped.

## Assessment Requirement Traceability

| Requirement | Implementation | Verification |
|---|---|---|
| CSV streamed incrementally | `apps/order-service/src/processor.ts` | `apps/order-service/tests/processor.test.ts` |
| At most 50 events/sec | `apps/order-service/src/rate-limiter.ts` | `apps/order-service/tests/rate-limiter.test.ts` |
| BUY and SELL positions | `apps/position-service/src/services/position-engine.ts` | `apps/position-service/tests/position-engine.test.ts` |
| Negative and zero positions | Position engine `Map` mutation | `position-engine.test.ts` |
| First valid event wins | Validation before processed-ID `Set` insertion | `apps/position-service/tests/app.test.ts` |
| Invalid rows do not stop processing | Per-row validation and continue | `apps/order-service/tests/processor.test.ts` |
| `GET /position` snapshot | `apps/position-service/src/app.ts` | `apps/position-service/tests/app.test.ts` |
| Concurrent correctness | Synchronous receiver critical section | Concurrent HTTP tests in `app.test.ts` |
| Two independent processes | Separate workspace entry points | `apps/order-service/tests/supplied-dataset.e2e.test.ts` |
| Configurable ports and paths | Zod startup configuration | `apps/order-service/tests/config.test.ts` |
| Original input integrity | Streaming statistics and SHA-256 | `supplied-dataset-integrity.test.ts` |

## Design Decisions

### HTTP instead of a message broker

HTTP keeps the two processes independent, exposes explicit delivery outcomes, and is directly permitted by the assessment. Bounded retries plus receiver idempotency make ambiguous duplicate delivery safe without adding durable infrastructure that is out of scope.

### Map and Set instead of a database

Persistence is explicitly out of scope. `Map` provides average O(1) position updates and `Set` provides average O(1) duplicate checks. The Set intentionally grows with accepted unique event IDs.

### SSE instead of Socket.io

Dashboard traffic is one-way server-to-browser observability. SSE provides reconnection and named events using the browser platform without a bidirectional socket dependency.

### Sequential producer processing

Awaiting each valid event preserves CSV order, makes the 50 events/second limit deterministic, and keeps delivery semantics easy to reason about.

### Receiver idempotency

A receiver may commit an event while its response is lost. Retrying can therefore redeliver; the processed-ID Set prevents a second position mutation within the process lifetime.

## Dashboard Preview

Run `npm run dev` and open `http://localhost:5173` to view real processing and completed states. No fabricated or repository-missing screenshots are referenced.


## Trade-offs and Known Limitations

- State and idempotency reset when the Position Service restarts, as allowed by the assessment.
- Ordered, one-at-a-time HTTP delivery favors determinism over maximum throughput.
- Retry exhaustion is logged and counted; there is no durable dead-letter queue.
- The dashboard receives live SSE updates and periodically reconciles against the snapshot API; it is optional and can be removed without affecting either service.

Out-of-scope production extensions could include a durable idempotency store, message broker and dead-letter handling, metrics/tracing, horizontal coordination, and authentication if product requirements later demand them.

## AI Assistance

See [AI_USAGE.md](AI_USAGE.md) for the required disclosure.
