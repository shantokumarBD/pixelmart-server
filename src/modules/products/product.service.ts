import mongoose from "mongoose";
import { Category } from "../../models/category.model.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";
import type { ListProductsQuery } from "./product.validation.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSortOrder(sort: ListProductsQuery["sort"]): Record<string, 1 | -1> {
  if (sort === "popular") return { totalSales: -1, createdAt: -1 };
  if (sort === "price-low") return { price: 1, createdAt: -1 };
  if (sort === "price-high") return { price: -1, createdAt: -1 };
  return { createdAt: -1 };
}

export async function listPublicProducts(query: ListProductsQuery): Promise<{
  products: unknown[];
  meta: PaginationMeta;
}> {
  const filter: Record<string, unknown> = { status: "APPROVED" };

  // Hide products from blocked sellers
  const blockedSellerIds = await User.find({ status: "BLOCKED" }).distinct("_id");
  if (blockedSellerIds.length > 0) {
    filter.sellerId = { $nin: blockedSellerIds };
  }

  if (query.category) {
    if (mongoose.isValidObjectId(query.category)) {
      filter.categoryId = new mongoose.Types.ObjectId(query.category);
    } else {
      const categoryDoc = await Category.findOne({
        slug: query.category.toLowerCase(),
        isActive: true,
      })
        .select("_id")
        .lean();

      if (!categoryDoc) {
        return {
          products: [],
          meta: {
            page: query.page,
            limit: query.limit,
            total: 0,
            totalPages: 0,
          },
        };
      }

      filter.categoryId = categoryDoc._id;
    }
  }

  if (query.fileType) {
    filter.fileType = query.fileType;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceFilter: Record<string, number> = {};
    if (query.minPrice !== undefined) priceFilter.$gte = query.minPrice;
    if (query.maxPrice !== undefined) priceFilter.$lte = query.maxPrice;
    filter.price = priceFilter;
  }

  if (query.rating !== undefined && query.rating > 0) {
    filter.averageRating = { $gte: query.rating };
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { title: regex },
      { shortDescription: regex },
      { sellerName: regex },
      { categoryName: regex },
      { tags: regex },
      { fileType: regex },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const sortOrder = getSortOrder(query.sort);

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort(sortOrder)
      .skip(skip)
      .limit(query.limit)
      .select("-storageKey")
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    products,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getPublicProductBySlug(slug: string) {
  const product = await Product.findOne({ slug, status: "APPROVED" })
    .select("-storageKey")
    .lean();

  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  const seller = await User.findById(product.sellerId)
    .select("status image bio")
    .lean();

  if (!seller || seller.status === "BLOCKED") {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  return {
    ...product,
    sellerImage: seller.image ?? null,
    sellerBio: seller.bio ?? null,
  };
}