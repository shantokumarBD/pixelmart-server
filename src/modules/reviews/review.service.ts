import mongoose from "mongoose";
import { Order } from "../../models/order.model.js";
import { Product } from "../../models/product.model.js";
import { Review } from "../../models/review.model.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AdminReviewsQuery,
  CreateReviewInput,
  PaginationQuery,
  SellerReviewsQuery,
  UpdateReviewInput,
} from "./review.validation.js";

interface RatingStats {
  averageRating: number;
  reviewCount: number;
}

async function recalculateProductRating(
  productId: mongoose.Types.ObjectId
): Promise<void> {
  const result = await Review.aggregate<RatingStats>([
    {
      $match: {
        productId,
        isRemoved: false,
      },
    },
    {
      $group: {
        _id: "$productId",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  const stats = result[0];
  const averageRating = stats ? Math.round(stats.averageRating * 10) / 10 : 0;
  const reviewCount = stats ? stats.reviewCount : 0;

  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        averageRating,
        reviewCount,
      },
    }
  );
}

function buildMeta(page: number, limit: number, total: number) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

export async function getHomeReviews(limit: number) {
  return Review.find({ isRemoved: false })
    .sort({ createdAt: -1 })
    .limit(limit)
    .select("_id productId buyerName productTitle rating comment createdAt")
    .lean();
}

export async function getProductReviews(
  productId: string,
  query: PaginationQuery
) {
  const productObjectId = new mongoose.Types.ObjectId(productId);
  const skip = (query.page - 1) * query.limit;

  const filter = {
    productId: productObjectId,
    isRemoved: false,
  };

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("_id productId buyerId buyerName rating comment createdAt updatedAt")
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    meta: buildMeta(query.page, query.limit, total),
  };
}

export async function getMyReviews(buyerId: string, query: PaginationQuery) {
  const filter = {
    buyerId: new mongoose.Types.ObjectId(buyerId),
  };
  const skip = (query.page - 1) * query.limit;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select(
        "_id productId orderId buyerName productTitle rating comment isRemoved moderationReason moderatedAt createdAt updatedAt"
      )
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    meta: buildMeta(query.page, query.limit, total),
  };
}

export async function getSellerReviews(
  sellerId: string,
  query: SellerReviewsQuery
) {
  const filter: {
    sellerId: mongoose.Types.ObjectId;
    isRemoved: boolean;
    productId?: mongoose.Types.ObjectId;
    rating?: number;
  } = {
    sellerId: new mongoose.Types.ObjectId(sellerId),
    isRemoved: false,
  };

  if (query.productId) {
    filter.productId = new mongoose.Types.ObjectId(query.productId);
  }
  if (query.rating !== undefined) {
    filter.rating = query.rating;
  }

  const skip = (query.page - 1) * query.limit;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select("_id productId buyerName productTitle rating comment createdAt updatedAt")
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    meta: buildMeta(query.page, query.limit, total),
  };
}

export async function getAdminReviews(query: AdminReviewsQuery) {
  const filter: { isRemoved?: boolean } = {};
  if (query.isRemoved !== undefined) {
    filter.isRemoved = query.isRemoved;
  }

  const skip = (query.page - 1) * query.limit;

  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select(
        "_id productId orderId buyerId sellerId buyerName productTitle rating comment isRemoved moderationReason moderatedBy moderatedAt createdAt updatedAt"
      )
      .lean(),
    Review.countDocuments(filter),
  ]);

  return {
    reviews,
    meta: buildMeta(query.page, query.limit, total),
  };
}

export async function createReview(
  buyerId: string,
  buyerName: string,
  input: CreateReviewInput
) {
  const product = await Product.findById(input.productId).lean();
  if (!product) {
    throw new AppError(404, "Product not found", "NOT_FOUND");
  }

  if (product.sellerId.toString() === buyerId) {
    throw new AppError(
      403,
      "You cannot review your own product",
      "FORBIDDEN_OWNERSHIP"
    );
  }

  const paidOrder = await Order.findOne({
    buyerId: new mongoose.Types.ObjectId(buyerId),
    paymentStatus: "PAID",
    "items.productId": product._id,
  })
    .sort({ paidAt: -1 })
    .select("_id")
    .lean();

  if (!paidOrder) {
    throw new AppError(
      403,
      "Only verified buyers who purchased this product can write a review",
      "FORBIDDEN_PURCHASE_REQUIRED"
    );
  }

  const existing = await Review.findOne({
    productId: product._id,
    buyerId: new mongoose.Types.ObjectId(buyerId),
  }).lean();

  if (existing) {
    throw new AppError(
      409,
      "You have already reviewed this product",
      "CONFLICT_DUPLICATE_REVIEW"
    );
  }

  let created;
  try {
    created = await Review.create({
      productId: product._id,
      orderId: paidOrder._id,
      buyerId: new mongoose.Types.ObjectId(buyerId),
      sellerId: product.sellerId,
      buyerName,
      productTitle: product.title,
      rating: input.rating,
      comment: input.comment,
      isRemoved: false,
      moderationReason: null,
      moderatedBy: null,
      moderatedAt: null,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new AppError(
        409,
        "You have already reviewed this product",
        "CONFLICT_DUPLICATE_REVIEW"
      );
    }
    throw error;
  }

  await recalculateProductRating(product._id);
  return created.toObject();
}

export async function updateOwnReview(
  reviewId: string,
  buyerId: string,
  input: UpdateReviewInput
) {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new AppError(404, "Review not found", "NOT_FOUND");
  }

  if (review.buyerId.toString() !== buyerId) {
    throw new AppError(
      403,
      "You do not have permission to edit this review",
      "FORBIDDEN_OWNERSHIP"
    );
  }

  if (review.isRemoved) {
    throw new AppError(
      403,
      "This review was removed by an admin and cannot be edited",
      "INVALID_STATE_TRANSITION"
    );
  }

  if (input.rating !== undefined) {
    review.rating = input.rating;
  }
  if (input.comment !== undefined) {
    review.comment = input.comment;
  }

  await review.save();
  await recalculateProductRating(review.productId);
  return review.toObject();
}

export async function deleteOwnReview(reviewId: string, buyerId: string) {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new AppError(404, "Review not found", "NOT_FOUND");
  }

  if (review.buyerId.toString() !== buyerId) {
    throw new AppError(
      403,
      "You do not have permission to delete this review",
      "FORBIDDEN_OWNERSHIP"
    );
  }

  if (review.isRemoved) {
    throw new AppError(
      403,
      "This review was removed by an admin and cannot be deleted",
      "INVALID_STATE_TRANSITION"
    );
  }

  const productId = review.productId;
  await Review.deleteOne({ _id: review._id });
  await recalculateProductRating(productId);

  return { deletedId: reviewId };
}

export async function moderateReview(
  reviewId: string,
  adminId: string,
  moderationReason: string
) {
  const review = await Review.findById(reviewId);
  if (!review) {
    throw new AppError(404, "Review not found", "NOT_FOUND");
  }

  if (review.isRemoved) {
    throw new AppError(
      409,
      "This review has already been removed",
      "INVALID_STATE_TRANSITION"
    );
  }

  review.isRemoved = true;
  review.moderationReason = moderationReason;
  review.moderatedBy = new mongoose.Types.ObjectId(adminId);
  review.moderatedAt = new Date();

  await review.save();
  await recalculateProductRating(review.productId);
  return review.toObject();
}