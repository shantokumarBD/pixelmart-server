import { z } from "zod";

export const recommendQuerySchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(3, "Please enter at least 3 characters to describe what you need")
      .max(400, "Query cannot exceed 400 characters"),
  })
  .strict();

export type RecommendQueryInput = z.infer<typeof recommendQuerySchema>;