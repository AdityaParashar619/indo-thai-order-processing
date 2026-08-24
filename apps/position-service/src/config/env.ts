import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  POSITION_SERVICE_PORT: z.coerce.number().int().min(1).max(65535).default(4001),

  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) throw new Error(`Invalid environment configuration: ${result.error.message}`);

export const env = result.data;