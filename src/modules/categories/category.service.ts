import mongoose from "mongoose";
import { Category } from "../../models/category.model.js";
import { Product } from "../../models/product.model.js";
import { AppError } from "../../utils/AppError.js";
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

export async function getAllActiveCategories() {
  return Category.find({ isActive: true })
    .sort({ sortOrder: 1, name: 1 })
    .select("_id name slug description sortOrder isActive")
    .lean();
}

export async function createCategoryInDB(body: CreateCategoryInput) {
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

  return Category.create({
    name: body.name,
    slug,
    description: body.description ?? null,
    sortOrder: body.sortOrder ?? 0,
    isActive: true,
  });
}

export async function updateCategoryInDB(
  id: string,
  body: UpdateCategoryInput
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, "Invalid category ID", "VALIDATION_ERROR");
  }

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

  if (body.name !== undefined) {
    await Product.updateMany(
      { categoryId: updated._id },
      { $set: { categoryName: updated.name } }
    );
  }

  return updated;
}