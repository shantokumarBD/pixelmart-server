import { z } from "zod";

export const cloudinarySignSchema = z
  .object({
    kind: z.enum(["image", "product_file"]),
  })
  .strict();

export type CloudinarySignInput = z.infer<typeof cloudinarySignSchema>;