import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  createCategory,
  getActiveCategories,
  updateCategory,
} from "./category.controller.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "./category.validation.js";

const categoryRouter = Router();

categoryRouter.get("/", getActiveCategories);
categoryRouter.post(
  "/",
  verifyToken,
  requireRole("ADMIN"),
  validateBody(createCategorySchema),
  createCategory
);
categoryRouter.patch(
  "/:id",
  verifyToken,
  requireRole("ADMIN"),
  validateBody(updateCategorySchema),
  updateCategory
);

export { categoryRouter };