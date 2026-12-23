import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  getAllApplications,
  getAllVerificationsHandler,
  getMyApplication,
  reviewApplication,
  reviewVerificationHandler,
  submitApplication,
  submitVerificationHandler,
} from "./sellerApplication.controller.js";
import {
  reviewSellerApplicationSchema,
  submitSellerApplicationSchema,
  submitVerificationSchema,
} from "./sellerApplication.validation.js";

const sellerApplicationRouter = Router();

sellerApplicationRouter.get("/me", verifyToken, getMyApplication);
sellerApplicationRouter.post(
  "/",
  verifyToken,
  requireRole("BUYER"),
  validateBody(submitSellerApplicationSchema),
  submitApplication
);

// Seller Verification (Static routes mounted before /:userId/review)
sellerApplicationRouter.post(
  "/verification",
  verifyToken,
  requireRole("SELLER"),
  validateBody(submitVerificationSchema),
  submitVerificationHandler
);
sellerApplicationRouter.get(
  "/verification",
  verifyToken,
  requireRole("ADMIN"),
  getAllVerificationsHandler
);
sellerApplicationRouter.patch(
  "/verification/:userId",
  verifyToken,
  requireRole("ADMIN"),
  validateBody(reviewSellerApplicationSchema),
  reviewVerificationHandler
);

sellerApplicationRouter.get(
  "/",
  verifyToken,
  requireRole("ADMIN"),
  getAllApplications
);
sellerApplicationRouter.patch(
  "/:userId/review",
  verifyToken,
  requireRole("ADMIN"),
  validateBody(reviewSellerApplicationSchema),
  reviewApplication
);

export { sellerApplicationRouter };