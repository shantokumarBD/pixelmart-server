import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createOrderWithStripeCheckout,
  previewOrder,
} from "./order.service.js";
import type { OrderItemsInput } from "./order.validation.js";

export async function previewOrderHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as OrderItemsInput;
  const data = await previewOrder(req.user.id, body.productIds);

  sendResponse(res, {
    data,
  });
}

export async function createOrderHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as OrderItemsInput;
  const data = await createOrderWithStripeCheckout(
    req.user.id,
    req.user.email,
    body.productIds
  );

  sendResponse(res, {
    statusCode: 201,
    message: "Checkout session created",
    data,
  });
}