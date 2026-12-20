import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getPublicProductBySlug,
  listPublicProducts,
} from "./product.service.js";
import { listProductsQuerySchema } from "./product.validation.js";

export async function getPublicProducts(
  req: Request,
  res: Response
): Promise<void> {
  const query = listProductsQuerySchema.parse(req.query);
  const result = await listPublicProducts(query);

  sendResponse(res, {
    data: result.products,
    meta: result.meta,
  });
}

export async function getProductBySlug(
  req: Request,
  res: Response
): Promise<void> {
  const rawSlug = req.params.slug;
  const slug = (Array.isArray(rawSlug) ? rawSlug[0] : rawSlug)?.trim().toLowerCase();

  if (!slug) {
    throw new AppError(400, "Product slug is required", "VALIDATION_ERROR");
  }

  const product = await getPublicProductBySlug(slug);

  sendResponse(res, {
    data: product,
  });
}