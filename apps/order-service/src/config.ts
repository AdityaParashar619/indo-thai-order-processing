import "dotenv/config";
import { z } from "zod";
const schema = z.object({
  POSITION_SERVICE_URL: z.string().url().default("http://localhost:4001"),
  INPUT_FILE_PATH: z.string().min(1).default("../../data/order_updates.csv"),
  MAX_EVENTS_PER_SECOND: z.coerce.number().int().positive().default(50),
  DELIVERY_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(3),
  DELIVERY_RETRY_DELAY_MS: z.coerce.number().int().nonnegative().default(100),
  EXPECTED_TOTAL_ROWS: z.coerce.number().int().positive().optional(),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});
export function parseConfig(environment: NodeJS.ProcessEnv) {
  const parsed = schema.safeParse(environment);
  if (!parsed.success) throw new Error(`Invalid environment configuration: ${parsed.error.message}`);
  return parsed.data;
}
export const config = parseConfig(process.env);
