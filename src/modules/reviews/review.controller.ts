import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createReview,
  deleteOwnReview,
  getAdminReviews,
  getHomeReviews,
  getMyReviews,
  getProductReviews,
  getSellerReviews,
  moderateReview,
  updateOwnReview,
} from "./review.service.js";
import {
  adminReviewsQuerySchema,
  createReviewSchema,
  homeReviewsQuerySchema,
  moderateReviewSchema,
  paginationQuerySchema,
  productIdParamSchema,
  reviewIdParamSchema,
  sellerReviewsQuerySchema,
  updateReviewSchema,
} from "./review.validation.js";

function requireRequestUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }
  return req.user;
}

export async function getHomeReviewsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const parsed = homeReviewsQuerySchema.safeParse(req.query);
  if (!parsed.success) throw parsed.error;

  const data = await getHomeReviews(parsed.data.limit);
  sendResponse(res, { data });
}

export async function getProductReviewsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const parsedParams = productIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) throw parsedParams.error;

  const parsedQuery = paginationQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) throw parsedQuery.error;

  const { reviews, meta } = await getProductReviews(
    parsedParams.data.productId,
    parsedQuery.data
  );

  sendResponse(res, { data: reviews, meta });
}

export async function getMyReviewsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedQuery = paginationQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) throw parsedQuery.error;

  const { reviews, meta } = await getMyReviews(user.id, parsedQuery.data);
  sendResponse(res, { data: reviews, meta });
}

export async function getSellerReviewsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedQuery = sellerReviewsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) throw parsedQuery.error;

  const { reviews, meta } = await getSellerReviews(user.id, parsedQuery.data);
  sendResponse(res, { data: reviews, meta });
}

export async function getAdminReviewsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const parsedQuery = adminReviewsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) throw parsedQuery.error;

  const { reviews, meta } = await getAdminReviews(parsedQuery.data);
  sendResponse(res, { data: reviews, meta });
}

export async function createReviewHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedBody = createReviewSchema.safeParse(req.body);
  if (!parsedBody.success) throw parsedBody.error;

  const data = await createReview(user.id, user.name, parsedBody.data);
  sendResponse(res, {
    statusCode: 201,
    message: "Review submitted successfully",
    data,
  });
}

export async function updateReviewHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedParams = reviewIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) throw parsedParams.error;

  const parsedBody = updateReviewSchema.safeParse(req.body);
  if (!parsedBody.success) throw parsedBody.error;

  const data = await updateOwnReview(
    parsedParams.data.id,
    user.id,
    parsedBody.data
  );
  sendResponse(res, {
    message: "Review updated successfully",
    data,
  });
}

export async function deleteReviewHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedParams = reviewIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) throw parsedParams.error;

  const data = await deleteOwnReview(parsedParams.data.id, user.id);
  sendResponse(res, {
    message: "Review deleted successfully",
    data,
  });
}

export async function moderateReviewHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireRequestUser(req);
  const parsedParams = reviewIdParamSchema.safeParse(req.params);
  if (!parsedParams.success) throw parsedParams.error;

  const parsedBody = moderateReviewSchema.safeParse(req.body);
  if (!parsedBody.success) throw parsedBody.error;

  const data = await moderateReview(
    parsedParams.data.id,
    user.id,
    parsedBody.data.moderationReason
  );
  sendResponse(res, {
    message: "Review removed successfully",
    data,
  });
}