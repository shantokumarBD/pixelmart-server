import { z } from "zod";
import { PAYMENT_STATUSES } from "../../constants/domain.js";

export const checkoutStatusQuerySchema = z.object({
  session_id: z.string().trim().min(1, "session_id is required"),
});

export const cancelPaymentSchema = z.object({
  sessionId: z.string().trim().min(1, "sessionId is required"),
});

export const listPaymentsQuerySchema = z.object({
  stripeSessionId: z.string().trim().max(200).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type CheckoutStatusQuery = z.infer<typeof checkoutStatusQuerySchema>;
export type CancelPaymentInput = z.infer<typeof cancelPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;