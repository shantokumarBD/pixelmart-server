import { z } from "zod";
import { DIGITAL_FILE_TYPES } from "../../constants/domain.js";

export const PRODUCT_SORT_OPTIONS = [
  "recent",
  "popular",
  "price-low",
  "price-high",
] as const;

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

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;