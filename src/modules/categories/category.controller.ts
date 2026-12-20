import type { Request, Response } from "express";
import mongoose from "mongoose";
import { Category } from "../../models/category.model.js";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.validation.js";

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function getActiveCategories(
  _req: Request,
  res: Response
): Promise<void> {
  const categories = await Category.find({ isActive: true })
    .sort({ sortOrder: 1, name: 1 })
    .select("_id name slug description sortOrder isActive")
    .lean();

  sendResponse(res, {
    data: categories,
  });
}

export async function createCategory(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as CreateCategoryInput;
  const slug = body.slug ?? toSlug(body.name);

  if (!slug) {
    throw new AppError(400, "Valid category name is required", "VALIDATION_ERROR");
  }

  const existing = await Category.findOne({
    $or: [{ slug }, { name: body.name }],
  }).lean();

  if (existing) {
    throw new AppError(
      409,
      "Category with this name or slug already exists",
      "CONFLICT"
    );
  }

  const created = await Category.create({
    name: body.name,
    slug,
    description: body.description ?? null,
    sortOrder: body.sortOrder ?? 0,
    isActive: true,
  });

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

  if (!id || !mongoose.isValidObjectId(id)) {
    throw new AppError(400, "Invalid category ID", "VALIDATION_ERROR");
  }

  const body = req.body as UpdateCategoryInput;
  if (Object.keys(body).length === 0) {
    throw new AppError(400, "No fields provided to update", "VALIDATION_ERROR");
  }

  const updated = await Category.findByIdAndUpdate(
    id,
    { $set: body },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "Category not found", "NOT_FOUND");
  }

  sendResponse(res, {
    message: "Category updated successfully",
    data: updated,
  });
}