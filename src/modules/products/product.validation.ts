import mongoose from "mongoose";
import { z } from "zod";
import {
  DIGITAL_FILE_TYPES,
  MAX_PRODUCT_FILE_BYTES,
  MIN_PRODUCT_PRICE_PAISA,
  PRODUCT_STATUSES,
} from "../../constants/domain.js";

export const PRODUCT_SORT_OPTIONS = [
  "recent",
  "popular",
  "price-low",
  "price-high",
] as const;

const httpUrlSchema = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .refine(
    (val) => val.startsWith("https://") || val.startsWith("http://"),
    "URL must start with http:// or https://"
  );

const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => mongoose.isValidObjectId(val), "Invalid ID format");

export const listProductsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  fileType: z.enum(DIGITAL_FILE_TYPES).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  sort: z.enum(PRODUCT_SORT_OPTIONS).default("recent"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listSellerProductsQuerySchema = z.object({
  status: z.enum(PRODUCT_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const listAdminProductsQuerySchema = z.object({
  status: z.enum(PRODUCT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const moderateProductSchema = z
  .object({
    action: z.enum(["APPROVE", "REJECT"]),
    rejectionReason: z
      .string()
      .trim()
      .min(5, "Rejection reason must be at least 5 characters")
      .max(300, "Rejection reason cannot exceed 300 characters")
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.action !== "REJECT" || Boolean(data.rejectionReason),
    {
      message: "Rejection reason is required when rejecting a product",
      path: ["rejectionReason"],
    }
  );

export const createProductSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    categoryId: objectIdSchema,
    shortDescription: z.string().trim().min(10).max(240),
    fullDescription: z.string().trim().min(20).max(5000),
    thumbnailUrl: httpUrlSchema,
    previewUrls: z.array(httpUrlSchema).max(5).default([]),
    storageKey: z.string().trim().min(3).max(300),
    fileType: z.enum(DIGITAL_FILE_TYPES),
    fileSizeBytes: z.number().int().min(1).max(MAX_PRODUCT_FILE_BYTES),
    price: z.number().int().min(MIN_PRODUCT_PRICE_PAISA),
    discountPrice: z.number().int().min(MIN_PRODUCT_PRICE_PAISA).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(30)).min(1).max(10),
    version: z.string().trim().min(1).max(24).optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.discountPrice === undefined ||
      data.discountPrice === null ||
      data.discountPrice < data.price,
    {
      message: "Discount price must be lower than regular price",
      path: ["discountPrice"],
    }
  );

export const updateProductSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    categoryId: objectIdSchema.optional(),
    shortDescription: z.string().trim().min(10).max(240).optional(),
    fullDescription: z.string().trim().min(20).max(5000).optional(),
    thumbnailUrl: httpUrlSchema.optional(),
    previewUrls: z.array(httpUrlSchema).max(5).optional(),
    storageKey: z.string().trim().min(3).max(300).optional(),
    fileType: z.enum(DIGITAL_FILE_TYPES).optional(),
    fileSizeBytes: z.number().int().min(1).max(MAX_PRODUCT_FILE_BYTES).optional(),
    price: z.number().int().min(MIN_PRODUCT_PRICE_PAISA).optional(),
    discountPrice: z.number().int().min(MIN_PRODUCT_PRICE_PAISA).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(30)).min(1).max(10).optional(),
    version: z.string().trim().min(1).max(24).optional(),
    updateNote: z
      .string()
      .trim()
      .min(3, "Update note must be at least 3 characters")
      .max(400, "Update note cannot exceed 400 characters")
      .nullable()
      .optional(),
  })
  .strict();

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
export type ListSellerProductsQuery = z.infer<typeof listSellerProductsQuerySchema>;
export type ListAdminProductsQuery = z.infer<typeof listAdminProductsQuerySchema>;
export type ModerateProductInput = z.infer<typeof moderateProductSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;