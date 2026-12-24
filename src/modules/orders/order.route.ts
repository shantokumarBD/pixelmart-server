import { Router } from "express";
import {
  requireRole,
  verifyAdmin,
  verifyBuyer,
  verifyToken,
} from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { createCouponSchema } from "./coupon.validation.js";
import {
  createCouponHandler,
  createOrderHandler,
  deleteCouponHandler,
  getAdminOrdersHandler,
  getBuyerProductUpdatesHandler,
  getMyOrdersHandler,
  getSellerSalesHandler,
  listCouponsHandler,
  previewOrderHandler,
  toggleCouponHandler,
} from "./order.controller.js";
import { orderItemsInputSchema } from "./order.validation.js";

const orderRouter = Router();

orderRouter.post(
  "/preview",
  verifyToken,
  verifyBuyer,
  validateBody(orderItemsInputSchema),
  previewOrderHandler
);

orderRouter.post(
  "/",
  verifyToken,
  verifyBuyer,
  validateBody(orderItemsInputSchema),
  createOrderHandler
);

orderRouter.get(
  "/my",
  verifyToken,
  requireRole("BUYER", "SELLER"),
  getMyOrdersHandler
);

orderRouter.get(
  "/updates",
  verifyToken,
  requireRole("BUYER", "SELLER"),
  getBuyerProductUpdatesHandler
);

orderRouter.get(
  "/seller",
  verifyToken,
  requireRole("SELLER"),
  getSellerSalesHandler
);

orderRouter.get("/admin", verifyToken, verifyAdmin, getAdminOrdersHandler);

orderRouter.get("/coupons", verifyToken, verifyAdmin, listCouponsHandler);

orderRouter.post(
  "/coupons",
  verifyToken,
  verifyAdmin,
  validateBody(createCouponSchema),
  createCouponHandler
);

orderRouter.patch(
  "/coupons/:code/toggle",
  verifyToken,
  verifyAdmin,
  toggleCouponHandler
);

orderRouter.delete(
  "/coupons/:code",
  verifyToken,
  verifyAdmin,
  deleteCouponHandler
);

export { orderRouter };