import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createAdminCoupon,
  deleteAdminCoupon,
  listAdminCoupons,
  toggleAdminCoupon,
} from "./coupon.service.js";
import {
  couponCodeParamSchema,
  type CreateCouponInput,
} from "./coupon.validation.js";
import {
  createOrderWithStripeCheckout,
  getBuyerProductUpdates,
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
  const data = await previewOrder(
    req.user.id,
    body.productIds,
    body.couponCode
  );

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
    body.productIds,
    body.couponCode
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

export async function getBuyerProductUpdatesHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const updates = await getBuyerProductUpdates(req.user.id);
  sendResponse(res, { data: updates });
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

export async function listCouponsHandler(
  _req: Request,
  res: Response
): Promise<void> {
  const coupons = await listAdminCoupons();
  sendResponse(res, { data: coupons });
}

export async function createCouponHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as CreateCouponInput;
  const coupon = await createAdminCoupon(req.user.id, body);

  sendResponse(res, {
    statusCode: 201,
    message: `Promo coupon ${coupon.code} created`,
    data: coupon,
  });
}

export async function toggleCouponHandler(
  req: Request,
  res: Response
): Promise<void> {
  const { code } = couponCodeParamSchema.parse(req.params);
  const coupon = await toggleAdminCoupon(code);

  sendResponse(res, {
    message: coupon.isActive
      ? `Coupon ${coupon.code} activated`
      : `Coupon ${coupon.code} paused`,
    data: coupon,
  });
}

export async function deleteCouponHandler(
  req: Request,
  res: Response
): Promise<void> {
  const { code } = couponCodeParamSchema.parse(req.params);
  const result = await deleteAdminCoupon(code);

  sendResponse(res, {
    message: `Coupon ${result.code} deleted`,
    data: result,
  });
}