import crypto from "node:crypto";
import mongoose from "mongoose";
import { Category } from "../../models/category.model.js";
import { Order } from "../../models/order.model.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";
import type {
  CreateProductInput,
  ListProductsQuery,
  ListSellerProductsQuery,
  UpdateProductInput,
} from "./product.validation.js";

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

function createUniqueSlug(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "product"}-${suffix}`;
}

export async function listSellerProducts(
  sellerId: string,
  query: ListSellerProductsQuery
): Promise<{ products: unknown[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = {
    sellerId: new mongoose.Types.ObjectId(sellerId),
  };

  if (query.status) {
    filter.status = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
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

export async function createSellerProduct(
  sellerId: string,
  sellerName: string,
  body: CreateProductInput
) {
  const category = await Category.findOne({
    _id: body.categoryId,
    isActive: true,
  })
    .select("_id name")
    .lean();

  if (!category) {
    throw new AppError(
      400,
      "Selected category is invalid or inactive",
      "VALIDATION_ERROR"
    );
  }

  const created = await Product.create({
    sellerId,
    sellerName,
    categoryId: category._id,
    categoryName: category.name,
    title: body.title,
    slug: createUniqueSlug(body.title),
    shortDescription: body.shortDescription,
    fullDescription: body.fullDescription,
    thumbnailUrl: body.thumbnailUrl,
    previewUrls: body.previewUrls,
    storageKey: body.storageKey,
    fileType: body.fileType,
    fileSizeBytes: body.fileSizeBytes,
    price: body.price,
    discountPrice: body.discountPrice ?? null,
    tags: body.tags.map((tag) => tag.toLowerCase()),
    status: "PENDING",
  });

  const result = created.toObject();
  const { storageKey: _hidden, ...publicData } = result;
  return publicData;
}

export async function updateSellerProduct(
  productId: string,
  sellerId: string,
  body: UpdateProductInput
) {
  if (!mongoose.isValidObjectId(productId)) {
    throw new AppError(400, "Invalid product ID", "VALIDATION_ERROR");
  }

  if (Object.keys(body).length === 0) {
    throw new AppError(400, "No fields provided to update", "VALIDATION_ERROR");
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  if (product.sellerId.toString() !== sellerId) {
    throw new AppError(403, "You do not own this product", "FORBIDDEN_OWNERSHIP");
  }

  const nextPrice = body.price ?? product.price;
  const nextDiscount =
    body.discountPrice !== undefined ? body.discountPrice : product.discountPrice;

  if (nextDiscount !== null && nextDiscount >= nextPrice) {
    throw new AppError(
      400,
      "Discount price must be lower than regular price",
      "VALIDATION_ERROR"
    );
  }

  if (body.categoryId) {
    const category = await Category.findOne({
      _id: body.categoryId,
      isActive: true,
    })
      .select("_id name")
      .lean();

    if (!category) {
      throw new AppError(
        400,
        "Selected category is invalid or inactive",
        "VALIDATION_ERROR"
      );
    }

    product.categoryId = category._id;
    product.categoryName = category.name;
  }

  const needsReapproval =
    body.title !== undefined ||
    body.categoryId !== undefined ||
    body.price !== undefined ||
    body.discountPrice !== undefined ||
    body.storageKey !== undefined ||
    body.fileType !== undefined ||
    body.fileSizeBytes !== undefined;

  if (body.title !== undefined) product.title = body.title;
  if (body.shortDescription !== undefined) product.shortDescription = body.shortDescription;
  if (body.fullDescription !== undefined) product.fullDescription = body.fullDescription;
  if (body.thumbnailUrl !== undefined) product.thumbnailUrl = body.thumbnailUrl;
  if (body.previewUrls !== undefined) product.previewUrls = body.previewUrls;
  if (body.storageKey !== undefined) product.storageKey = body.storageKey;
  if (body.fileType !== undefined) product.fileType = body.fileType;
  if (body.fileSizeBytes !== undefined) product.fileSizeBytes = body.fileSizeBytes;
  if (body.price !== undefined) product.price = body.price;
  if (body.discountPrice !== undefined) product.discountPrice = body.discountPrice;
  if (body.tags !== undefined) product.tags = body.tags.map((tag) => tag.toLowerCase());

  if (needsReapproval) {
    product.status = "PENDING";
    product.rejectionReason = null;
    product.reviewedBy = null;
    product.reviewedAt = null;
  }

  await product.save();
  const result = product.toObject();
  const { storageKey: _hidden, ...publicData } = result;
  return publicData;
}

export async function deleteOrArchiveSellerProduct(
  productId: string,
  sellerId: string
): Promise<{ action: "DELETED" | "ARCHIVED"; productId: string }> {
  if (!mongoose.isValidObjectId(productId)) {
    throw new AppError(400, "Invalid product ID", "VALIDATION_ERROR");
  }

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  if (product.sellerId.toString() !== sellerId) {
    throw new AppError(403, "You do not own this product", "FORBIDDEN_OWNERSHIP");
  }

  const hasPaidOrder = await Order.exists({
    "items.productId": product._id,
    paymentStatus: "PAID",
  });

  if (hasPaidOrder) {
    product.status = "ARCHIVED";
    await product.save();
    return { action: "ARCHIVED", productId };
  }

  await Product.deleteOne({ _id: product._id });
  return { action: "DELETED", productId };
}