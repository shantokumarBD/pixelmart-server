import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  getAllApplications,
  getMyApplication,
  reviewApplication,
  submitApplication,
} from "./sellerApplication.controller.js";
import {
  reviewSellerApplicationSchema,
  submitSellerApplicationSchema,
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