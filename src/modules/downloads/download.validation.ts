import mongoose from "mongoose";
import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), "Invalid ID format");

export const recentDownloadsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(6),
});

export const downloadParamsSchema = z.object({
  orderId: objectIdSchema,
  productId: objectIdSchema,
});

export type RecentDownloadsQuery = z.infer<typeof recentDownloadsQuerySchema>;
export type DownloadParams = z.infer<typeof downloadParamsSchema>;