import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import {
  createReviewHandler,
  deleteReviewHandler,
  getAdminReviewsHandler,
  getHomeReviewsHandler,
  getMyReviewsHandler,
  getProductReviewsHandler,
  getSellerReviewsHandler,
  moderateReviewHandler,
  updateReviewHandler,
} from "./review.controller.js";

const reviewRouter = Router();

// Public routes (static routes before dynamic /:id)
reviewRouter.get("/home", getHomeReviewsHandler);
reviewRouter.get("/product/:productId", getProductReviewsHandler);

// Authenticated role-specific list routes
reviewRouter.get("/my", verifyToken, requireRole("BUYER"), getMyReviewsHandler);
reviewRouter.get(
  "/seller",
  verifyToken,
  requireRole("SELLER"),
  getSellerReviewsHandler
);
reviewRouter.get(
  "/admin",
  verifyToken,
  requireRole("ADMIN"),
  getAdminReviewsHandler
);

// Buyer review CRUD
reviewRouter.post("/", verifyToken, requireRole("BUYER"), createReviewHandler);
reviewRouter.patch(
  "/:id",
  verifyToken,
  requireRole("BUYER"),
  updateReviewHandler
);
reviewRouter.delete(
  "/:id",
  verifyToken,
  requireRole("BUYER"),
  deleteReviewHandler
);

// Admin soft-removal moderation
reviewRouter.patch(
  "/:id/moderate",
  verifyToken,
  requireRole("ADMIN"),
  moderateReviewHandler
);

export { reviewRouter };