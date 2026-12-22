import crypto from "node:crypto";
import mongoose from "mongoose";
import { env } from "../../configs/env.js";
import { stripe } from "../../configs/stripe.js";
import {
  PLATFORM_COMMISSION_RATE,
  type DigitalFileType,
} from "../../constants/domain.js";
import { Order } from "../../models/order.model.js";
import { Payment } from "../../models/payment.model.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaymentStatus } from "../../constants/domain.js";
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
  discountAmount: number;
  finalAmount: number;
}

function createOrderCode(): string {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `PM-${stamp}-${rand}`;
}

async function loadAndValidateCheckoutProducts(
  buyerId: string,
  rawProductIds: string[]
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
  let discountAmount = 0;

  const items: ValidatedCheckoutItem[] = products.map((product) => {
    const regularPrice = product.price;
    const effectivePrice =
      product.discountPrice !== null && product.discountPrice < product.price
        ? product.discountPrice
        : product.price;

    subtotal += regularPrice;
    discountAmount += regularPrice - effectivePrice;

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

  return {
    items,
    subtotal,
    discountAmount,
    finalAmount: subtotal - discountAmount,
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

export async function previewOrder(buyerId: string, rawProductIds: string[]) {
  const checkout = await loadAndValidateCheckoutProducts(buyerId, rawProductIds);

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
    discountAmount: checkout.discountAmount,
    finalAmount: checkout.finalAmount,
    currency: "BDT",
  };
}

export async function createOrderWithStripeCheckout(
  buyerId: string,
  buyerEmail: string,
  rawProductIds: string[]
) {
  const checkout = await loadAndValidateCheckoutProducts(buyerId, rawProductIds);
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
    currency: "BDT",
    paymentStatus: "PENDING",
    orderStatus: "PENDING",
    paidAt: null,
  });

  const frontendBase = env.FRONTEND_URL.replace(/\/+$/, "");

  try {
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
        "_id orderCode subtotal discountAmount finalAmount currency paymentStatus orderStatus paidAt createdAt items.productId items.sellerId items.titleSnapshot items.thumbnailSnapshot items.fileTypeSnapshot items.unitPrice items.quantity items.downloadCount items.lastDownloadedAt"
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