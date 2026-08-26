import { z } from "zod";
const nonBlankString = z.string().refine((value) => value.trim().length > 0, "must not be blank");
export const orderEventSchema = z.object({ event_id: nonBlankString, symbol: nonBlankString, transaction_type: z.enum(["BUY", "SELL"]), quantity: z.number().int().positive() }).strict();
export const formatValidationErrors = (error: z.ZodError): Array<{ field: string; message: string }> => error.issues.map((issue) => ({ field: issue.path.length ? issue.path.join(".") : "body", message: issue.message }));
