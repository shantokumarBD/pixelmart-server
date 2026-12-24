import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  comparePublicProducts,
  createSellerProduct,
  deleteOrArchiveSellerProduct,
  getPublicProductBySlug,
  listPublicProducts,
  listSellerProducts,
  updateSellerProduct,
} from "./product.service.js";
import {
  archiveProduct,
  deleteOrArchiveAdminProduct,
  listAdminProducts,
  moderateProduct,
} from "./productAdmin.service.js";
import {
  type CreateProductInput,
  listAdminProductsQuerySchema,
  listProductsQuerySchema,
  listSellerProductsQuerySchema,
  type ModerateProductInput,
  type UpdateProductInput,
} from "./product.validation.js";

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

export async function compareProductsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const rawIds = String(req.query.ids ?? "");
  const data = await comparePublicProducts(rawIds);

  sendResponse(res, { data });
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

export async function getSellerProducts(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const query = listSellerProductsQuerySchema.parse(req.query);
  const result = await listSellerProducts(req.user.id, query);

  sendResponse(res, {
    data: result.products,
    meta: result.meta,
  });
}

export async function getAdminProducts(
  req: Request,
  res: Response
): Promise<void> {
  const query = listAdminProductsQuerySchema.parse(req.query);
  const result = await listAdminProducts(query);

  sendResponse(res, {
    data: result.products,
    meta: result.meta,
  });
}

export async function createProduct(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const product = await createSellerProduct(
    req.user.id,
    req.user.name,
    req.body as CreateProductInput
  );

  sendResponse(res, {
    statusCode: 201,
    message: "Product submitted for approval",
    data: product,
  });
}

export async function updateProduct(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!id) {
    throw new AppError(400, "Product ID is required", "VALIDATION_ERROR");
  }

  const product = await updateSellerProduct(
    id,
    req.user.id,
    req.body as UpdateProductInput
  );

  sendResponse(res, {
    message: "Product updated successfully",
    data: product,
  });
}

export async function moderateAdminProduct(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as ModerateProductInput;
  const product = await moderateProduct(
    String(req.params.id),
    req.user.id,
    body
  );

  sendResponse(res, {
    message:
      body.action === "APPROVE"
        ? "Product approved and published"
        : "Product rejected",
    data: product,
  });
}

export async function archiveSellerOrAdminProduct(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const product = await archiveProduct(
    String(req.params.id),
    req.user.id,
    req.user.role
  );

  sendResponse(res, {
    message: "Product archived successfully",
    data: product,
  });
}

export async function deleteOrArchiveProduct(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!id) {
    throw new AppError(400, "Product ID is required", "VALIDATION_ERROR");
  }

  const result =
    req.user.role === "ADMIN"
      ? await deleteOrArchiveAdminProduct(id)
      : await deleteOrArchiveSellerProduct(id, req.user.id);

  const message =
    result.action === "ARCHIVED"
      ? "Product archived because it has paid orders"
      : "Product deleted successfully";

  sendResponse(res, {
    message,
    data: result,
  });
}