import { z } from "zod";

const httpUrlSchema = z
  .string()
  .trim()
  .url("Image must be a valid URL")
  .refine(
    (val) => val.startsWith("https://") || val.startsWith("http://"),
    "Image URL must start with http:// or https://"
  );

export const updateMeSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name cannot exceed 80 characters")
      .optional(),
    image: httpUrlSchema.nullable().optional(),
    phone: z
      .string()
      .trim()
      .min(6, "Phone must be at least 6 characters")
      .max(20, "Phone cannot exceed 20 characters")
      .nullable()
      .optional(),
    bio: z
      .string()
      .trim()
      .max(500, "Bio cannot exceed 500 characters")
      .nullable()
      .optional(),
  })
  .strict();

export type UpdateMeInput = z.infer<typeof updateMeSchema>;