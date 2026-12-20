import { z } from "zod";

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug can only contain lowercase letters, numbers, and hyphens"
  );

export const createCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(60, "Category name cannot exceed 60 characters"),
    slug: slugSchema.optional(),
    description: z
      .string()
      .trim()
      .max(240, "Description cannot exceed 240 characters")
      .nullable()
      .optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must be at least 2 characters")
      .max(60, "Category name cannot exceed 60 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(240, "Description cannot exceed 240 characters")
      .nullable()
      .optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(999).optional(),
  })
  .strict();

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;