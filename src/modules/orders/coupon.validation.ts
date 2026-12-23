import { z } from "zod";

const couponCodeRegex = /^[A-Z0-9_-]{3,24}$/;

export const createCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((val) => val.toUpperCase())
      .refine(
        (val) => couponCodeRegex.test(val),
        "Code must be 3-24 characters using A-Z, 0-9, _ or -"
      ),
    discountPercent: z.coerce
      .number()
      .int("Discount percentage must be a whole number")
      .min(1, "Minimum discount is 1%")
      .max(80, "Maximum discount is 80%"),
    minSubtotal: z.coerce.number().int().min(0).default(0),
    maxDiscountAmount: z.coerce.number().int().min(100).nullable().optional(),
    maxUses: z.coerce.number().int().min(1).nullable().optional(),
    expiresAt: z
      .string()
      .datetime({ message: "Invalid expiry date format" })
      .nullable()
      .optional(),
  })
  .strict();

export const couponCodeParamSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((val) => val.toUpperCase())
    .refine((val) => couponCodeRegex.test(val), "Invalid coupon code"),
});

export type CreateCouponInput = z.infer<typeof createCouponSchema>;