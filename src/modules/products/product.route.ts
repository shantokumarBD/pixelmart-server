import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  createProduct,
  deleteOrArchiveProduct,
  getProductBySlug,
  getPublicProducts,
  getSellerProducts,
  updateProduct,
} from "./product.controller.js";
import {
  createProductSchema,
  updateProductSchema,
} from "./product.validation.js";

const productRouter = Router();

productRouter.get("/", getPublicProducts);
productRouter.get("/mine", verifyToken, requireRole("SELLER"), getSellerProducts);
productRouter.get("/:slug", getProductBySlug);

productRouter.post(
  "/",
  verifyToken,
  requireRole("SELLER"),
  validateBody(createProductSchema),
  createProduct
);
productRouter.patch(
  "/:id",
  verifyToken,
  requireRole("SELLER"),
  validateBody(updateProductSchema),
  updateProduct
);
productRouter.delete(
  "/:id",
  verifyToken,
  requireRole("SELLER"),
  deleteOrArchiveProduct
);

export { productRouter };