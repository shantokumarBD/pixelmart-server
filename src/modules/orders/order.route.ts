import { Router } from "express";
import {
  requireRole,
  verifyAdmin,
  verifyBuyer,
  verifyToken,
} from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  createOrderHandler,
  getAdminOrdersHandler,
  getMyOrdersHandler,
  getSellerSalesHandler,
  previewOrderHandler,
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
  "/seller",
  verifyToken,
  requireRole("SELLER"),
  getSellerSalesHandler
);

orderRouter.get("/admin", verifyToken, verifyAdmin, getAdminOrdersHandler);

export { orderRouter };