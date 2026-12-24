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
import { expireOrSyncStripeSession } from "../payments/payment.service.js";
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

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

  const uniqueSellerIds = Array.from(
    new Set(products.map((p) => p.sellerId.toString()))
  ).map((id) => new mongoose.Types.ObjectId(id));

  const activeSellerCount = await User.countDocuments({
    _id: { $in: uniqueSellerIds },
    role: "SELLER",
    status: "ACTIVE",
  });

  if (activeSellerCount !== uniqueSellerIds.length) {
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

  const baseItems = products.map((product) => {
    const regularPrice = product.price;
    const effectivePrice =
      product.discountPrice !== null && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;

    subtotal += regularPrice;
    itemDiscountAmount += regularPrice - effectivePrice;

    return {
      productId: product._id,
      sellerId: product.sellerId,
      titleSnapshot: product.title,
      thumbnailSnapshot: product.thumbnailUrl,
      fileTypeSnapshot: product.fileType,
      storageKeySnapshot: product.storageKey,
      regularPrice,
      unitPrice: effectivePrice,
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

  // Allocate coupon discount proportionally across items so commission + sellerNet === finalAmount
  let remainingCouponDiscount = couponDiscountAmount;
  const items: ValidatedCheckoutItem[] = baseItems.map((item, index) => {
    let itemCouponShare = 0;
    if (couponDiscountAmount > 0 && effectiveSubtotal > 0) {
      if (index === baseItems.length - 1) {
        itemCouponShare = remainingCouponDiscount;
      } else {
        itemCouponShare = Math.round(
          (item.unitPrice / effectiveSubtotal) * couponDiscountAmount
        );
        remainingCouponDiscount -= itemCouponShare;
      }
    }

    const netPaidForItem = Math.max(0, item.unitPrice - itemCouponShare);
    const commissionAmount = Math.round(
      netPaidForItem * PLATFORM_COMMISSION_RATE
    );
    const sellerNetAmount = netPaidForItem - commissionAmount;

    return {
      ...item,
      commissionRate: PLATFORM_COMMISSION_RATE,
      commissionAmount,
      sellerNetAmount,
    };
  });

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
  productIds: mongoose.Types.ObjectId[],
  normalizedCouponCode?: string
): Promise<void> {
  const buyerObjectId = new mongoose.Types.ObjectId(buyerId);

  const conflictCondition: Array<Record<string, unknown>> = [
    { "items.productId": { $in: productIds } },
  ];
  if (normalizedCouponCode) {
    conflictCondition.push({ "couponSnapshot.code": normalizedCouponCode });
  }

  const staleOrders = await Order.find({
    buyerId: buyerObjectId,
    paymentStatus: "PENDING",
    $or: conflictCondition,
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

  const expirableOrderIds: mongoose.Types.ObjectId[] = [];
  let syncedPaidConflict = false;

  for (const payment of stalePayments) {
    const state = await expireOrSyncStripeSession(payment.stripeSessionId);
    if (state === "PAID") {
      syncedPaidConflict = true;
    } else {
      expirableOrderIds.push(payment.orderId);
    }
  }

  // Also cancel orphan pending orders that had no payment doc (e.g. failed session creation)
  const paymentOrderSet = new Set(stalePayments.map((p) => p.orderId.toString()));
  for (const order of staleOrders) {
    if (!paymentOrderSet.has(order._id.toString())) {
      expirableOrderIds.push(order._id);
    }
  }

  if (expirableOrderIds.length > 0) {
    await Promise.all([
      Payment.updateMany(
        { orderId: { $in: expirableOrderIds }, status: "PENDING" },
        { $set: { status: "CANCELLED" } }
      ),
      Order.updateMany(
        { _id: { $in: expirableOrderIds }, paymentStatus: "PENDING" },
        { $set: { paymentStatus: "CANCELLED", orderStatus: "CANCELLED" } }
      ),
    ]);
  }

  if (syncedPaidConflict) {
    throw new AppError(
      409,
      "An earlier checkout already completed payment. Please refresh your purchases.",
      "ALREADY_PURCHASED"
    );
  }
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
  const productObjectIds = Array.from(new Set(rawProductIds)).map(
    (id) => new mongoose.Types.ObjectId(id)
  );
  const normalizedCouponCode = rawCouponCode?.trim().toUpperCase() || undefined;

  await expireConflictingPendingOrders(
    buyerId,
    productObjectIds,
    normalizedCouponCode
  );

  const checkout = await loadAndValidateCheckoutProducts(
    buyerId,
    rawProductIds,
    rawCouponCode
  );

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
  const filter: Record<string, unknown> = {
    buyerId: new mongoose.Types.ObjectId(buyerId),
  };

  if (query.status) {
    filter.paymentStatus = query.status;
  }

  if (query.search) {
    const safeRegex = { $regex: escapeRegex(query.search), $options: "i" };
    filter.$or = [
      { orderCode: safeRegex },
      { "items.titleSnapshot": safeRegex },
    ];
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