import mongoose from "mongoose";
import type { ProductStatus, UserRole } from "../../constants/domain.js";
import { Order } from "../../models/order.model.js";
import { Product } from "../../models/product.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";
import type {
  ListAdminProductsQuery,
  ModerateProductInput,
} from "./product.validation.js";

interface AdminProductFilter {
  status?: ProductStatus;
  $or?: Array<
    | { title: RegExp }
    | { sellerName: RegExp }
    | { categoryName: RegExp }
  >;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidProductId(productId: string): void {
  if (!mongoose.isValidObjectId(productId)) {
    throw new AppError(400, "Invalid product ID", "VALIDATION_ERROR");
  }
}

export async function listAdminProducts(
  query: ListAdminProductsQuery
): Promise<{ products: unknown[]; meta: PaginationMeta }> {
  const filter: AdminProductFilter = {};

  if (query.status) {
    filter.status = query.status;
  }

  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { title: pattern },
      { sellerName: pattern },
      { categoryName: pattern },
    ];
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

export async function moderateProduct(
  productId: string,
  adminId: string,
  body: ModerateProductInput
) {
  assertValidProductId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  if (product.status === "ARCHIVED") {
    throw new AppError(
      400,
      "Archived products cannot be moderated",
      "VALIDATION_ERROR"
    );
  }

  if (body.action === "APPROVE") {
    product.status = "APPROVED";
    product.rejectionReason = null;
  } else {
    product.status = "REJECTED";
    product.rejectionReason =
      body.rejectionReason ?? "Product rejected by admin";
  }

  product.reviewedBy = new mongoose.Types.ObjectId(adminId);
  product.reviewedAt = new Date();
  await product.save();

  return Product.findById(product._id).select("-storageKey").lean();
}

export async function archiveProduct(
  productId: string,
  requesterId: string,
  requesterRole: UserRole
) {
  assertValidProductId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  if (
    requesterRole !== "ADMIN" &&
    product.sellerId.toString() !== requesterId
  ) {
    throw new AppError(403, "You do not own this product", "FORBIDDEN_OWNERSHIP");
  }

  product.status = "ARCHIVED";
  await product.save();

  return Product.findById(product._id).select("-storageKey").lean();
}

export async function deleteOrArchiveAdminProduct(
  productId: string
): Promise<{ action: "DELETED" | "ARCHIVED"; productId: string }> {
  assertValidProductId(productId);

  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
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