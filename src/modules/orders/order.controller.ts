import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createOrderWithStripeCheckout,
  getMyOrders,
  previewOrder,
} from "./order.service.js";
import {
  listOrdersQuerySchema,
  type OrderItemsInput,
} from "./order.validation.js";

import { getSellerSales, listAdminOrders } from "./orderAnalytics.service.js";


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

export async function getMyOrdersHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const parsed = listOrdersQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw parsed.error;
  }

  const result = await getMyOrders(req.user.id, parsed.data);

  sendResponse(res, {
    data: result.orders,
    meta: result.meta,
  });
}

export async function getSellerSalesHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const query = listOrdersQuerySchema.parse(req.query);
  const { sales, meta } = await getSellerSales(req.user.id, query);

  sendResponse(res, { data: sales, meta });
}

export async function getAdminOrdersHandler(
  req: Request,
  res: Response
): Promise<void> {
  const query = listOrdersQuerySchema.parse(req.query);
  const { orders, meta } = await listAdminOrders(query);

  sendResponse(res, { data: orders, meta });
}