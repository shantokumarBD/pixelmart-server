import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../../configs/env.js";
import { stripe } from "../../configs/stripe.js";
import {
  PLATFORM_COMMISSION_RATE,
  type DigitalFileType,
  type PaymentStatus,
} from "../../constants/domain.js";
import { type ICouponSnapshot, Order } from "../../models/order.model.js";
import { Payment } from "../../models/payment.model.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { validateAndCalculateCoupon } from "./coupon.service.js";
import type { ListOrdersQuery } from "./order.validation.js";

interface ValidatedCheckoutItem {
  productId: mongoose.Types.ObjectId;
  sellerId: mongoose.Types.ObjectId;
  titleSnapshot: string;
  thumbnailSnapshot: string;
  fileTypeSnapshot: DigitalFileType;
  storageKeySnapshot: string;
  regularPrice: number;
  unitPrice: number;
  commissionRate: number;
  commissionAmount: number;
  sellerNetAmount: number;
}

interface ValidatedCheckoutData {
  items: ValidatedCheckoutItem[];
  subtotal: number;
  itemDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  finalAmount: number;
  couponSnapshot: ICouponSnapshot | null;
}

function createOrderCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PM-${stamp}-${rand}`;
}

async function loadAndValidateCheckoutProducts(
  buyerId: string,
  rawProductIds: string[],
  rawCouponCode?: string
): Promise<ValidatedCheckoutData> {
  const uniqueIds = Array.from(new Set(rawProductIds));
  const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));

  const products = await Product.find({
    _id: { $in: objectIds },
    status: "APPROVED",
  }).lean();

  if (products.length !== uniqueIds.length) {
    throw new AppError(
      400,
      "One or more selected products are unavailable",
      "PRODUCT_UNAVAILABLE"
    );
  }

  const sellerIds = products.map((p) => p.sellerId);
  const blockedSellers = await User.find({
    _id: { $in: sellerIds },
    status: "BLOCKED",
  })
    .select("_id")
    .lean();

  if (blockedSellers.length > 0) {
    throw new AppError(
      400,
      "One or more selected products are currently unavailable",
      "PRODUCT_UNAVAILABLE"
    );
  }

  const buyerObjectId = new mongoose.Types.ObjectId(buyerId);
  const alreadyOwned = await Order.exists({
    buyerId: buyerObjectId,
    paymentStatus: "PAID",
    "items.productId": { $in: objectIds },
  });

  if (alreadyOwned) {
    throw new AppError(
      409,
      "You already own one or more selected products",
      "ALREADY_PURCHASED"
    );
  }

  let subtotal = 0;
  let itemDiscountAmount = 0;

  const items: ValidatedCheckoutItem[] = products.map((product) => {
    const regularPrice = product.price;
    const effectivePrice =
      product.discountPrice !== null && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;

    subtotal += regularPrice;
    itemDiscountAmount += regularPrice - effectivePrice;

    const commissionAmount = Math.round(
      effectivePrice * PLATFORM_COMMISSION_RATE
    );
    const sellerNetAmount = effectivePrice - commissionAmount;

    return {
      productId: product._id,
      sellerId: product.sellerId,
      titleSnapshot: product.title,
      thumbnailSnapshot: product.thumbnailUrl,
      fileTypeSnapshot: product.fileType,
      storageKeySnapshot: product.storageKey,
      regularPrice,
      unitPrice: effectivePrice,
      commissionRate: PLATFORM_COMMISSION_RATE,
      commissionAmount,
      sellerNetAmount,
    };
  });

  const effectiveSubtotal = subtotal - itemDiscountAmount;
  const trimmedCoupon = rawCouponCode?.trim();
  const couponSnapshot =
    trimmedCoupon && trimmedCoupon.length > 0
      ? await validateAndCalculateCoupon(trimmedCoupon, effectiveSubtotal, buyerId)
      : null;

  const couponDiscountAmount = couponSnapshot?.discountAmount ?? 0;
  const discountAmount = itemDiscountAmount + couponDiscountAmount;

  return {
    items,
    subtotal,
    itemDiscountAmount,
    couponDiscountAmount,
    discountAmount,
    finalAmount: subtotal - discountAmount,
    couponSnapshot,
  };
}

async function expireConflictingPendingOrders(
  buyerId: string,
  productIds: mongoose.Types.ObjectId[]
): Promise<void> {
  const buyerObjectId = new mongoose.Types.ObjectId(buyerId);
  const staleOrders = await Order.find({
    buyerId: buyerObjectId,
    paymentStatus: "PENDING",
    "items.productId": { $in: productIds },
  })
    .select("_id")
    .lean();

  if (staleOrders.length === 0) {
    return;
  }

  const staleOrderIds = staleOrders.map((o) => o._id);
  const stalePayments = await Payment.find({
    orderId: { $in: staleOrderIds },
    status: "PENDING",
  }).lean();

  for (const payment of stalePayments) {
    try {
      await stripe.checkout.sessions.expire(payment.stripeSessionId);
    } catch {
      // Session may already be expired on Stripe's side
    }
  }

  await Promise.all([
    Payment.updateMany(
      { orderId: { $in: staleOrderIds }, status: "PENDING" },
      { $set: { status: "CANCELLED" } }
    ),
    Order.updateMany(
      { _id: { $in: staleOrderIds }, paymentStatus: "PENDING" },
      { $set: { paymentStatus: "CANCELLED", orderStatus: "CANCELLED" } }
    ),
  ]);
}

export async function previewOrder(
  buyerId: string,
  rawProductIds: string[],
  rawCouponCode?: string
) {
  const checkout = await loadAndValidateCheckoutProducts(
    buyerId,
    rawProductIds,
    rawCouponCode
  );

  return {
    items: checkout.items.map((item) => ({
      productId: item.productId,
      title: item.titleSnapshot,
      thumbnailUrl: item.thumbnailSnapshot,
      fileType: item.fileTypeSnapshot,
      regularPrice: item.regularPrice,
      unitPrice: item.unitPrice,
    })),
    subtotal: checkout.subtotal,
    itemDiscountAmount: checkout.itemDiscountAmount,
    couponDiscountAmount: checkout.couponDiscountAmount,
    discountAmount: checkout.discountAmount,
    finalAmount: checkout.finalAmount,
    appliedCoupon: checkout.couponSnapshot,
    currency: "BDT",
  };
}

export async function createOrderWithStripeCheckout(
  buyerId: string,
  buyerEmail: string,
  rawProductIds: string[],
  rawCouponCode?: string
) {
  const checkout = await loadAndValidateCheckoutProducts(
    buyerId,
    rawProductIds,
    rawCouponCode
  );
  const productObjectIds = checkout.items.map((item) => item.productId);

  await expireConflictingPendingOrders(buyerId, productObjectIds);

  const order = await Order.create({
    orderCode: createOrderCode(),
    buyerId: new mongoose.Types.ObjectId(buyerId),
    buyerEmail: buyerEmail.toLowerCase(),
    items: checkout.items.map((item) => ({
      productId: item.productId,
      sellerId: item.sellerId,
      titleSnapshot: item.titleSnapshot,
      thumbnailSnapshot: item.thumbnailSnapshot,
      fileTypeSnapshot: item.fileTypeSnapshot,
      storageKeySnapshot: item.storageKeySnapshot,
      unitPrice: item.unitPrice,
      quantity: 1,
      commissionRate: item.commissionRate,
      commissionAmount: item.commissionAmount,
      sellerNetAmount: item.sellerNetAmount,
      downloadCount: 0,
      lastDownloadedAt: null,
    })),
    subtotal: checkout.subtotal,
    discountAmount: checkout.discountAmount,
    finalAmount: checkout.finalAmount,
    couponSnapshot: checkout.couponSnapshot,
    currency: "BDT",
    paymentStatus: "PENDING",
    orderStatus: "PENDING",
    paidAt: null,
  });

  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, "");

  try {
    let stripeDiscounts: Array<{ coupon: string }> | undefined;

    if (checkout.couponSnapshot && checkout.couponDiscountAmount > 0) {
      const stripeCoupon = await stripe.coupons.create({
        amount_off: checkout.couponDiscountAmount,
        currency: "bdt",
        duration: "once",
        max_redemptions: 1,
        name: checkout.couponSnapshot.code,
      });
      stripeDiscounts = [{ coupon: stripeCoupon.id }];
    }

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: buyerEmail,
      line_items: checkout.items.map((item) => ({
        quantity: 1,
        price_data: {
          currency: "bdt",
          unit_amount: item.unitPrice,
          product_data: {
            name: item.titleSnapshot,
            images: item.thumbnailSnapshot ? [item.thumbnailSnapshot] : [],
          },
        },
      })),
      ...(stripeDiscounts ? { discounts: stripeDiscounts } : {}),
      metadata: {
        orderId: order._id.toString(),
        buyerId,
      },
      success_url: `${frontendBase}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${frontendBase}/payment/cancelled?session_id={CHECKOUT_SESSION_ID}`,
    });

    await Payment.create({
      orderId: order._id,
      buyerId: new mongoose.Types.ObjectId(buyerId),
      gateway: "STRIPE",
      stripeSessionId: session.id,
      amount: checkout.finalAmount,
      currency: "BDT",
      status: "PENDING",
      validatedAt: null,
      stripeDetails: null,
    });

    return {
      orderId: order._id,
      orderCode: order.orderCode,
      checkoutUrl: session.url,
      stripeSessionId: session.id,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      finalAmount: order.finalAmount,
      appliedCoupon: order.couponSnapshot,
      currency: order.currency,
    };
  } catch (error: unknown) {
    order.paymentStatus = "FAILED";
    order.orderStatus = "FAILED";
    await order.save();
    throw error;
  }
}

export async function getMyOrders(buyerId: string, query: ListOrdersQuery) {
  const filter: {
    buyerId: mongoose.Types.ObjectId;
    paymentStatus?: PaymentStatus;
  } = {
    buyerId: new mongoose.Types.ObjectId(buyerId),
  };

  if (query.status) {
    filter.paymentStatus = query.status;
  }

  const skip = (query.page - 1) * query.limit;

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select(
        "_id orderCode subtotal discountAmount finalAmount couponSnapshot currency paymentStatus orderStatus paidAt createdAt items.productId items.sellerId items.titleSnapshot items.thumbnailSnapshot items.fileTypeSnapshot items.unitPrice items.quantity items.downloadCount items.lastDownloadedAt"
      )
      .lean(),
    Order.countDocuments(filter),
  ]);

  return {
    orders,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}

export async function getBuyerProductUpdates(buyerId: string) {
  const paidOrders = await Order.find({
    buyerId: new mongoose.Types.ObjectId(buyerId),
    paymentStatus: "PAID",
  })
    .select("orderCode paidAt createdAt items.productId")
    .sort({ paidAt: -1 })
    .lean();

  const purchaseMap = new Map<
    string,
    { productId: mongoose.Types.ObjectId; orderCode: string; purchasedAt: Date }
  >();

  for (const order of paidOrders) {
    const purchasedAt = order.paidAt ?? order.createdAt;
    for (const item of order.items) {
      const key = item.productId.toString();
      if (!purchaseMap.has(key)) {
        purchaseMap.set(key, {
          productId: item.productId,
          orderCode: order.orderCode,
          purchasedAt,
        });
      }
    }
  }

  if (purchaseMap.size === 0) {
    return [];
  }

  const products = await Product.find({
    _id: { $in: Array.from(purchaseMap.values()).map((p) => p.productId) },
    status: "APPROVED",
    lastUpdatedAt: { $ne: null },
  })
    .select(
      "_id title slug thumbnailUrl fileType version updateNote lastUpdatedAt"
    )
    .sort({ lastUpdatedAt: -1 })
    .limit(20)
    .lean();

  return products.map((product) => {
    const purchase = purchaseMap.get(product._id.toString());
    const isNewSincePurchase = Boolean(
      product.lastUpdatedAt &&
        purchase &&
        product.lastUpdatedAt.getTime() > purchase.purchasedAt.getTime()
    );

    return {
      productId: product._id,
      title: product.title,
      slug: product.slug,
      thumbnailUrl: product.thumbnailUrl,
      fileType: product.fileType,
      version: product.version,
      updateNote: product.updateNote,
      lastUpdatedAt: product.lastUpdatedAt,
      orderCode: purchase?.orderCode ?? "",
      purchasedAt: purchase?.purchasedAt ?? null,
      isNewSincePurchase,
    };
  });
}