import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createCategoryInDB,
  getAllActiveCategories,
  updateCategoryInDB,
} from "./category.service.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.validation.js";

export async function getActiveCategories(
  _req: Request,
  res: Response
): Promise<void> {
  const categories = await getAllActiveCategories();

  sendResponse(res, {
    data: categories,
  });
}

export async function createCategory(
  req: Request,
  res: Response
): Promise<void> {
  const created = await createCategoryInDB(req.body as CreateCategoryInput);

  sendResponse(res, {
    statusCode: 201,
    message: "Category created successfully",
    data: created,
  });
}

export async function updateCategory(
  req: Request,
  res: Response
): Promise<void> {
  const rawId = req.params.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!id) {
    throw new AppError(400, "Category ID is required", "VALIDATION_ERROR");
  }

  const updated = await updateCategoryInDB(id, req.body as UpdateCategoryInput);

  sendResponse(res, {
    message: "Category updated successfully",
    data: updated,
  });
}