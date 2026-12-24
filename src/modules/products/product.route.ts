import { Router } from "express";
import { requireRole, verifyAdmin, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  archiveSellerOrAdminProduct,
  compareProductsHandler,
  createProduct,
  deleteOrArchiveProduct,
  getAdminProducts,
  getProductBySlug,
  getPublicProducts,
  getSellerProducts,
  moderateAdminProduct,
  updateProduct,
} from "./product.controller.js";
import {
  createProductSchema,
  moderateProductSchema,
  updateProductSchema,
} from "./product.validation.js";

const productRouter = Router();

productRouter.get("/", getPublicProducts);
productRouter.get("/compare", compareProductsHandler);
productRouter.get("/mine", verifyToken, requireRole("SELLER"), getSellerProducts);
productRouter.get("/admin", verifyToken, verifyAdmin, getAdminProducts);
productRouter.get("/:slug", getProductBySlug);

productRouter.post(
  "/",
  verifyToken,
  requireRole("SELLER"),
  validateBody(createProductSchema),
  createProduct
);
productRouter.patch(
  "/:id/moderation",
  verifyToken,
  verifyAdmin,
  validateBody(moderateProductSchema),
  moderateAdminProduct
);
productRouter.patch(
  "/:id/archive",
  verifyToken,
  requireRole("SELLER", "ADMIN"),
  archiveSellerOrAdminProduct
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
  requireRole("SELLER", "ADMIN"),
  deleteOrArchiveProduct
);

export { productRouter };