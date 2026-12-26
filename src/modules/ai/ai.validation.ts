import { z } from "zod";

export const chatHistoryItemSchema = z
  .object({
    role: z.enum(["user", "assistant"]),
    text: z.string().trim().min(1).max(400),
  })
  .strict();

export const recommendQuerySchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(2, "Please enter at least 2 characters to describe what you need")
      .max(400, "Query cannot exceed 400 characters"),
    history: z.array(chatHistoryItemSchema).max(6).default([]),
    currentProductSlug: z.string().trim().max(160).optional(),
  })
  .strict();

export const chatRequestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(2, "Please enter at least 2 characters")
      .max(400, "Message cannot exceed 400 characters"),
    history: z.array(chatHistoryItemSchema).max(10).default([]),
    currentProductSlug: z.string().trim().max(160).optional(),
    cartProductIds: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  })
  .strict();

export type ChatHistoryItem = z.infer<typeof chatHistoryItemSchema>;
export type RecommendQueryInput = z.infer<typeof recommendQuerySchema>;
export type ChatRequestInput = z.infer<typeof chatRequestSchema>;