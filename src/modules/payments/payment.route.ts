import { Router } from "express";
import { verifyAdmin, verifyBuyer, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  cancelPaymentHandler,
  getAdminPaymentsHandler,
  getCheckoutStatusHandler,
} from "./payment.controller.js";
import { cancelPaymentSchema } from "./payment.validation.js";

const paymentRouter = Router();

paymentRouter.get(
  "/checkout/status",
  verifyToken,
  verifyBuyer,
  getCheckoutStatusHandler
);

paymentRouter.post(
  "/cancel",
  verifyToken,
  verifyBuyer,
  validateBody(cancelPaymentSchema),
  cancelPaymentHandler
);

paymentRouter.get("/", verifyToken, verifyAdmin, getAdminPaymentsHandler);

export { paymentRouter };