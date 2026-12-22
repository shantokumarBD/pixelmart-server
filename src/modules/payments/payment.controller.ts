import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  cancelPendingPayment,
  getCheckoutStatus,
  handleStripeWebhook,
  listAdminPayments,
} from "./payment.service.js";
import {
  checkoutStatusQuerySchema,
  listPaymentsQuerySchema,
  type CancelPaymentInput,
} from "./payment.validation.js";

export async function stripeWebhookHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError(400, "Raw request body is required", "VALIDATION_ERROR");
  }

  const signature = req.header("stripe-signature");
  const data = await handleStripeWebhook(req.body, signature);

  sendResponse(res, {
    data,
  });
}

export async function getCheckoutStatusHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const parsed = checkoutStatusQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw parsed.error;
  }

  const data = await getCheckoutStatus(req.user.id, parsed.data.session_id);

  sendResponse(res, {
    data,
  });
}

export async function cancelPaymentHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as CancelPaymentInput;
  const data = await cancelPendingPayment(req.user.id, body.sessionId);

  sendResponse(res, {
    message: "Checkout session cancelled",
    data,
  });
}

export async function getAdminPaymentsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const parsed = listPaymentsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw parsed.error;
  }

  const result = await listAdminPayments(parsed.data);

  sendResponse(res, {
    data: result.items,
    meta: result.meta,
  });
}