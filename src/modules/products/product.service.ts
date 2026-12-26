import crypto from "node:crypto";
import mongoose from "mongoose";
import { cloudinary } from "../../configs/cloudinary.js";
import { MAX_PRODUCT_FILE_BYTES } from "../../constants/domain.js";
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
  if (sort === "price-low") return { effectivePrice: 1, createdAt: -1 };
  if (sort === "price-high") return { effectivePrice: -1, createdAt: -1 };
  return { createdAt: -1 };
}

async function verifyPrivateProductFile(storageKey: string): Promise<number> {
  if (!storageKey.startsWith("pixelmart/product-files/")) {
    throw new AppError(
      400,
      "Invalid deliverable storage location",
      "VALIDATION_ERROR"
    );
  }

  try {
    const resource = (await cloudinary.api.resource(storageKey, {
      resource_type: "raw",
      type: "authenticated",
    })) as { bytes?: number };

    const bytes = resource.bytes ?? 0;
    if (bytes <= 0 || bytes > MAX_PRODUCT_FILE_BYTES) {
      throw new AppError(
        400,
        "Deliverable file size must be between 1 byte and 10 MB",
        "VALIDATION_ERROR"
      );
    }

    return bytes;
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      400,
      "Uploaded deliverable file could not be verified in storage",
      "VALIDATION_ERROR"
    );
  }
}

export async function listPublicProducts(query: ListProductsQuery): Promise<{
  products: unknown[];
  meta: PaginationMeta;
}> {
  const emptyResult = {
    products: [],
    meta: {
      page: query.page,
      limit: query.limit,
      total: 0,
      totalPages: 0,
    },
  };

  const [activeSellerIds, activeCategoryIds] = await Promise.all([
    User.find({ role: "SELLER", status: "ACTIVE" }).distinct("_id"),
    Category.find({ isActive: true }).distinct("_id"),
  ]);

  if (activeSellerIds.length === 0 || activeCategoryIds.length === 0) {
    return emptyResult;
  }

  const filter: Record<string, unknown> = {
    status: "APPROVED",
    sellerId: { $in: activeSellerIds },
  };
  const andConditions: Record<string, unknown>[] = [];

  if (query.category) {
    if (mongoose.isValidObjectId(query.category)) {
      const requestedCategoryId = new mongoose.Types.ObjectId(query.category);
      const isCategoryActive = activeCategoryIds.some((id) =>
        id.equals(requestedCategoryId)
      );
      if (!isCategoryActive) {
        return emptyResult;
      }
      filter.categoryId = requestedCategoryId;
    } else {
      const categoryDoc = await Category.findOne({
        slug: query.category.toLowerCase(),
        isActive: true,
      })
        .select("_id")
        .lean();

      if (!categoryDoc) {
        return emptyResult;
      }

      filter.categoryId = categoryDoc._id;
    }
  } else {
    filter.categoryId = { $in: activeCategoryIds };
  }

  if (query.fileType) {
    filter.fileType = query.fileType;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const priceRange: Record<string, number> = {};
    if (query.minPrice !== undefined) priceRange.$gte = query.minPrice;
    if (query.maxPrice !== undefined) priceRange.$lte = query.maxPrice;

    andConditions.push({
      $or: [
        { discountPrice: { $ne: null, ...priceRange } },
        { discountPrice: null, price: priceRange },
      ],
    });
  }

  if (query.rating !== undefined && query.rating > 0) {
    filter.averageRating = { $gte: query.rating };
  }

  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    andConditions.push({
      $or: [
        { title: regex },
        { shortDescription: regex },
        { fullDescription: regex },
        { sellerName: regex },
        { categoryName: regex },
        { tags: regex },
        { fileType: regex },
      ],
    });
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const skip = (query.page - 1) * query.limit;
  const sortOrder = getSortOrder(query.sort);
  const needsEffectivePriceSort =
    query.sort === "price-low" || query.sort === "price-high";

  const [products, total] = await Promise.all([
    needsEffectivePriceSort
      ? Product.aggregate([
          { $match: filter },
          {
            $addFields: {
              effectivePrice: { $ifNull: ["$discountPrice", "$price"] },
            },
          },
          { $sort: sortOrder },
          { $skip: skip },
          { $limit: query.limit },
          { $project: { storageKey: 0, effectivePrice: 0 } },
        ])
      : Product.find(filter)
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

export async function comparePublicProducts(rawIds: string) {
  const uniqueIds = Array.from(
    new Set(
      rawIds
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );

  if (uniqueIds.length === 0 || uniqueIds.length > 3) {
    throw new AppError(
      400,
      "Please select between 1 and 3 products to compare",
      "VALIDATION_ERROR"
    );
  }

  for (const id of uniqueIds) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError(400, "Invalid product ID in compare list", "VALIDATION_ERROR");
    }
  }

  const activeSellerIds = await User.find({
    role: "SELLER",
    status: "ACTIVE",
  }).distinct("_id");

  const products = await Product.find({
    _id: { $in: uniqueIds.map((id) => new mongoose.Types.ObjectId(id)) },
    status: "APPROVED",
    sellerId: { $in: activeSellerIds },
  })
    .select("-storageKey")
    .lean();

  const byId = new Map(products.map((p) => [p._id.toString(), p]));
  return uniqueIds
    .map((id) => byId.get(id))
    .filter((item): item is NonNullable<typeof item> => item !== undefined);
}

export async function getPublicProductBySlug(slug: string) {
  const product = await Product.findOne({ slug, status: "APPROVED" })
    .select("-storageKey")
    .lean();

  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  const [seller, category] = await Promise.all([
    User.findById(product.sellerId).select("role status image bio").lean(),
    Category.findOne({ _id: product.categoryId, isActive: true })
      .select("_id")
      .lean(),
  ]);

  if (
    !seller ||
    seller.role !== "SELLER" ||
    seller.status !== "ACTIVE" ||
    !category
  ) {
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
  const [category, verifiedFileSizeBytes] = await Promise.all([
    Category.findOne({ _id: body.categoryId, isActive: true })
      .select("_id name")
      .lean(),
    verifyPrivateProductFile(body.storageKey),
  ]);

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
    fileSizeBytes: verifiedFileSizeBytes,
    price: body.price,
    discountPrice: body.discountPrice ?? null,
    tags: body.tags.map((tag) => tag.toLowerCase()),
    version: body.version ?? "1.0.0",
    updateNote: null,
    lastUpdatedAt: null,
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

  if (product.status === "ARCHIVED") {
    throw new AppError(
      400,
      "Archived products cannot be edited or resubmitted",
      "INVALID_STATE_TRANSITION"
    );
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

  let verifiedFileSizeBytes: number | undefined;
  if (body.storageKey !== undefined && body.storageKey !== product.storageKey) {
    verifiedFileSizeBytes = await verifyPrivateProductFile(body.storageKey);
  }

  const needsReapproval =
    product.status === "REJECTED" ||
    body.title !== undefined ||
    body.categoryId !== undefined ||
    body.price !== undefined ||
    body.discountPrice !== undefined ||
    body.storageKey !== undefined ||
    body.fileType !== undefined ||
    body.fileSizeBytes !== undefined;

  const hasMeaningfulReleaseUpdate =
    body.version !== undefined ||
    body.updateNote !== undefined ||
    verifiedFileSizeBytes !== undefined;

  if (body.title !== undefined) product.title = body.title;
  if (body.shortDescription !== undefined) product.shortDescription = body.shortDescription;
  if (body.fullDescription !== undefined) product.fullDescription = body.fullDescription;
  if (body.thumbnailUrl !== undefined) product.thumbnailUrl = body.thumbnailUrl;
  if (body.previewUrls !== undefined) product.previewUrls = body.previewUrls;
  if (body.storageKey !== undefined) product.storageKey = body.storageKey;
  if (body.fileType !== undefined) product.fileType = body.fileType;
  if (verifiedFileSizeBytes !== undefined) {
    product.fileSizeBytes = verifiedFileSizeBytes;
  }
  if (body.price !== undefined) product.price = body.price;
  if (body.discountPrice !== undefined) product.discountPrice = body.discountPrice;
  if (body.tags !== undefined) product.tags = body.tags.map((tag) => tag.toLowerCase());
  if (body.version !== undefined) product.version = body.version;
  if (body.updateNote !== undefined) product.updateNote = body.updateNote;
  if (hasMeaningfulReleaseUpdate) {
    product.lastUpdatedAt = new Date();
  }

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