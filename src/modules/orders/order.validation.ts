import mongoose from "mongoose";
import { z } from "zod";
import { PAYMENT_STATUSES } from "../../constants/domain.js";

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), "Invalid product ID format");

export const orderItemsInputSchema = z
  .object({
    productIds: z
      .array(objectIdSchema)
      .min(1, "Select at least one product")
      .max(20, "Maximum 20 products per order"),
    couponCode: z
      .string()
      .trim()
      .max(24, "Coupon code cannot exceed 24 characters")
      .optional(),
  })
  .strict();

export const listOrdersQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(PAYMENT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type OrderItemsInput = z.infer<typeof orderItemsInputSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;