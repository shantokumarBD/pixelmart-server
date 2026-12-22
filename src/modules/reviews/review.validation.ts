import mongoose from "mongoose";
import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), "Invalid ID format");

export const reviewIdParamSchema = z.object({
  id: objectIdSchema,
});

export const productIdParamSchema = z.object({
  productId: objectIdSchema,
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const homeReviewsQuerySchema = z.object({
  limit: z.coerce.number().int().min(4).max(20).default(6),
});

export const sellerReviewsQuerySchema = z.object({
  productId: objectIdSchema.optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const adminReviewsQuerySchema = z.object({
  isRemoved: z
    .enum(["true", "false"])
    .transform((val) => val === "true")
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const createReviewSchema = z
  .object({
    productId: objectIdSchema,
    rating: z.number().int().min(1, "Rating must be 1 to 5").max(5, "Rating must be 1 to 5"),
    comment: z
      .string()
      .trim()
      .min(10, "Comment must be at least 10 characters")
      .max(600, "Comment cannot exceed 600 characters"),
  })
  .strict();

export const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1, "Rating must be 1 to 5").max(5, "Rating must be 1 to 5").optional(),
    comment: z
      .string()
      .trim()
      .min(10, "Comment must be at least 10 characters")
      .max(600, "Comment cannot exceed 600 characters")
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.rating !== undefined || data.comment !== undefined,
    "Provide a rating or comment to update"
  );

export const moderateReviewSchema = z
  .object({
    moderationReason: z
      .string()
      .trim()
      .min(5, "Moderation reason must be at least 5 characters")
      .max(300, "Moderation reason cannot exceed 300 characters"),
  })
  .strict();

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
export type SellerReviewsQuery = z.infer<typeof sellerReviewsQuerySchema>;
export type AdminReviewsQuery = z.infer<typeof adminReviewsQuerySchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;