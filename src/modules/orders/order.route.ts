import { Router } from "express";
import { requireRole, verifyBuyer, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  createOrderHandler,
  getMyOrdersHandler,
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

export { orderRouter };