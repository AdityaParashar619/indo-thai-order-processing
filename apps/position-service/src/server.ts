import { createServer } from "node:http";
import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./utils/logger.js";
const server = createServer(createApp());
server.listen(env.POSITION_SERVICE_PORT, () => logger.info({ port: env.POSITION_SERVICE_PORT }, "position service listening"));
function shutdown(signal: string): void { logger.info({ signal }, "shutting down"); server.close((error) => { if (error) { logger.error({ err: error }, "graceful shutdown failed"); process.exitCode = 1; } }); }
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
