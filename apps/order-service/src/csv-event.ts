import { z } from "zod";
import type { OrderEvent } from "./types.js";
const rawSchema = z.object({
  event_id: z.string().refine((value) => value.trim().length > 0, "must not be blank"),
  symbol: z.string().refine((value) => value.trim().length > 0, "must not be blank"),
  transaction_type: z.enum(["BUY", "SELL"]),
  quantity: z.string().regex(/^[1-9]\d*$/, "must be a positive integer"),
}).strict();
export type CsvParseResult = { success: true; event: OrderEvent } | { success: false; reasons: Array<{ field: string; message: string }> };
export function parseCsvEvent(row: unknown): CsvParseResult {
  const parsed = rawSchema.safeParse(row);
  if (!parsed.success) return { success: false, reasons: parsed.error.issues.map((issue) => ({ field: issue.path.join(".") || "row", message: issue.message })) };
  const quantity = Number(parsed.data.quantity);
  if (!Number.isSafeInteger(quantity)) return { success: false, reasons: [{ field: "quantity", message: "must be a safe positive integer" }] };
  return { success: true, event: { ...parsed.data, quantity } };
}
