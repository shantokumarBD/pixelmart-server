import { z } from "zod";

const optionalUrlSchema = z
  .string()
  .trim()
  .url("Portfolio must be a valid URL")
  .refine(
    (val) => val.startsWith("https://") || val.startsWith("http://"),
    "URL must start with http:// or https://"
  )
  .nullable()
  .optional();

export const submitSellerApplicationSchema = z
  .object({
    storeName: z
      .string()
      .trim()
      .min(3, "Store name must be at least 3 characters")
      .max(80, "Store name cannot exceed 80 characters"),
    storeDescription: z
      .string()
      .trim()
      .min(20, "Store description must be at least 20 characters")
      .max(500, "Store description cannot exceed 500 characters"),
    portfolioUrl: optionalUrlSchema,
  })
  .strict();

export const submitVerificationSchema = z
  .object({
    documentUrl: z
      .string()
      .trim()
      .url("Verification document must be a valid URL")
      .refine(
        (val) => val.startsWith("https://") || val.startsWith("http://"),
        "URL must start with http:// or https://"
      ),
    note: z
      .string()
      .trim()
      .max(400, "Note cannot exceed 400 characters")
      .nullable()
      .optional(),
  })
  .strict();

export const reviewSellerApplicationSchema = z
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
      message: "Rejection reason is required when rejecting an application",
      path: ["rejectionReason"],
    }
  );

export const listSellerApplicationsQuerySchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

export type SubmitSellerApplicationInput = z.infer<
  typeof submitSellerApplicationSchema
>;
export type SubmitVerificationInput = z.infer<typeof submitVerificationSchema>;
export type ReviewSellerApplicationInput = z.infer<
  typeof reviewSellerApplicationSchema
>;
export type ListSellerApplicationsQuery = z.infer<
  typeof listSellerApplicationsQuerySchema
>;