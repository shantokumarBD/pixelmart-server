import { Router } from "express";
import { verifyBuyer, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { createOrderHandler, previewOrderHandler } from "./order.controller.js";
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

export { orderRouter };