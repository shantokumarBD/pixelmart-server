import mongoose from "mongoose";
import type Stripe from "stripe";
import { env } from "../../configs/env.js";
import { stripe } from "../../configs/stripe.js";
import type { PaymentStatus } from "../../constants/domain.js";
import { Order } from "../../models/order.model.js";
import { Payment, type IStripeDetails } from "../../models/payment.model.js";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { ListPaymentsQuery } from "./payment.validation.js";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function extractStripeDetails(
  eventId: string,
  paymentIntentId?: string
): Promise<IStripeDetails> {
  const details: IStripeDetails = {
    eventId,
    paymentMethodType: null,
    cardBrand: null,
    cardLast4: null,
    receiptUrl: null,
  };

  if (!paymentIntentId) {
    return details;
  }

  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(
      paymentIntentId,
      { expand: ["latest_charge"] }
    );

    const charge = paymentIntent.latest_charge;
    if (charge && typeof charge === "object") {
      details.receiptUrl = charge.receipt_url ?? null;
      details.paymentMethodType = charge.payment_method_details?.type ?? null;
      details.cardBrand = charge.payment_method_details?.card?.brand ?? null;
      details.cardLast4 = charge.payment_method_details?.card?.last4 ?? null;
    }
  } catch {
    // Keep sanitized fallback details if Stripe lookup fails temporarily
  }

  return details;
}

async function handleCheckoutCompleted(
  eventId: string,
  session: Stripe.Checkout.Session
): Promise<void> {
  if (session.payment_status !== "paid") {
    return;
  }

  const existingPayment = await Payment.findOne({
    stripeSessionId: session.id,
  })
    .select("_id orderId amount currency status")
    .lean();

  if (!existingPayment || existingPayment.status !== "PENDING") {
    return;
  }

  if (
    session.amount_total !== null &&
    session.amount_total !== existingPayment.amount
  ) {
    throw new AppError(400, "Payment amount mismatch", "VALIDATION_ERROR");
  }

  if (
    session.currency &&
    session.currency.toUpperCase() !== existingPayment.currency.toUpperCase()
  ) {
    throw new AppError(400, "Payment currency mismatch", "VALIDATION_ERROR");
  }

  const paymentIntentId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent?.id;

  const stripeDetails = await extractStripeDetails(eventId, paymentIntentId);
  const now = new Date();

  const dbSession = await mongoose.startSession();

  try {
    await dbSession.withTransaction(async () => {
      const updatedPayment = await Payment.findOneAndUpdate(
        { _id: existingPayment._id, status: "PENDING" },
        {
          $set: {
            status: "PAID",
            validatedAt: now,
            stripeDetails,
            ...(paymentIntentId ? { paymentIntentId } : {}),
          },
        },
        { new: true, session: dbSession }
      );

      if (!updatedPayment) {
        return;
      }

      const updatedOrder = await Order.findOneAndUpdate(
        { _id: existingPayment.orderId, paymentStatus: "PENDING" },
        {
          $set: {
            paymentStatus: "PAID",
            orderStatus: "COMPLETED",
            paidAt: now,
          },
        },
        { new: true, session: dbSession }
      );

      if (!updatedOrder) {
        return;
      }

      for (const item of updatedOrder.items) {
        const alreadyPurchasedEarlier = await Order.exists({
          _id: { $ne: updatedOrder._id },
          buyerId: updatedOrder.buyerId,
          paymentStatus: "PAID",
          "items.productId": item.productId,
        }).session(dbSession);

        if (!alreadyPurchasedEarlier) {
          await Product.updateOne(
            { _id: item.productId },
            { $inc: { totalSales: 1 } },
            { session: dbSession }
          );
        }
      }

      if (updatedOrder.couponSnapshot?.code) {
        const couponCode = updatedOrder.couponSnapshot.code;
        const adminWithCoupon = await User.findOne({
          role: "ADMIN",
          "promoCoupons.code": couponCode,
        })
          .select("promoCoupons")
          .session(dbSession)
          .lean();

        const coupon = adminWithCoupon?.promoCoupons?.find(
          (c) => c.code === couponCode
        );

        if (
          coupon &&
          (coupon.maxUses === null || coupon.usedCount < coupon.maxUses)
        ) {
          await User.updateOne(
            {
              role: "ADMIN",
              promoCoupons: {
                $elemMatch: {
                  code: couponCode,
                  ...(coupon.maxUses !== null
                    ? { usedCount: { $lt: coupon.maxUses } }
                    : {}),
                },
              },
            },
            { $inc: { "promoCoupons.$.usedCount": 1 } },
            { session: dbSession }
          );
        }
      }
    });
  } finally {
    await dbSession.endSession();
  }
}

async function handleCheckoutExpired(
  session: Stripe.Checkout.Session
): Promise<void> {
  const updatedPayment = await Payment.findOneAndUpdate(
    { stripeSessionId: session.id, status: "PENDING" },
    { $set: { status: "FAILED" } },
    { new: true }
  );

  if (!updatedPayment) {
    return;
  }

  await Order.updateOne(
    { _id: updatedPayment.orderId, paymentStatus: "PENDING" },
    { $set: { paymentStatus: "FAILED", orderStatus: "FAILED" } }
  );
}

/**
 * Verifies a pending Stripe Checkout session before expiring it so a race
 * between payment completion and cancellation/re-checkout never strands a paid order.
 */
export async function expireOrSyncStripeSession(
  stripeSessionId: string
): Promise<"PAID" | "EXPIRED"> {
  let session: Stripe.Checkout.Session;

  try {
    session = await stripe.checkout.sessions.retrieve(stripeSessionId);
  } catch {
    throw new AppError(
      502,
      "Could not verify payment session with Stripe. Please retry.",
      "STRIPE_ERROR"
    );
  }

  if (session.payment_status === "paid") {
    await handleCheckoutCompleted(`verify_${session.id}`, session);
    return "PAID";
  }

  if (session.status === "open") {
    try {
      await stripe.checkout.sessions.expire(stripeSessionId);
    } catch {
      const latest = await stripe.checkout.sessions.retrieve(stripeSessionId);
      if (latest.payment_status === "paid") {
        await handleCheckoutCompleted(`verify_${latest.id}`, latest);
        return "PAID";
      }
      if (latest.status === "open") {
        throw new AppError(
          502,
          "Could not cancel active Stripe session. Please retry.",
          "STRIPE_ERROR"
        );
      }
    }
  }

  return "EXPIRED";
}

export async function handleStripeWebhook(
  rawBody: Buffer,
  signature: string | undefined
): Promise<{ received: true }> {
  if (!signature) {
    throw new AppError(400, "Missing Stripe signature", "VALIDATION_ERROR");
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch {
    throw new AppError(400, "Invalid Stripe signature", "VALIDATION_ERROR");
  }

  switch (event.type) {
    case "checkout.session.completed":
      await handleCheckoutCompleted(event.id, event.data.object);
      break;
    case "checkout.session.expired":
      await handleCheckoutExpired(event.data.object);
      break;
    default:
      break;
  }

  return { received: true };
}

export async function getCheckoutStatus(
  buyerId: string,
  stripeSessionId: string
) {
  let payment = await Payment.findOne({
    stripeSessionId,
    buyerId: new mongoose.Types.ObjectId(buyerId),
  })
    .select("orderId stripeSessionId amount currency status validatedAt")
    .lean();

  if (!payment) {
    throw new AppError(404, "Payment session not found", "NOT_FOUND");
  }

  // Fallback verification if webhook has not arrived yet (e.g., localhost without Stripe CLI)
  if (payment.status === "PENDING") {
    try {
      const session = await stripe.checkout.sessions.retrieve(stripeSessionId);

      if (session.payment_status === "paid") {
        await handleCheckoutCompleted(`verify_${session.id}`, session);
      } else if (session.status === "expired") {
        await handleCheckoutExpired(session);
      }

      const refreshed = await Payment.findById(payment._id)
        .select("orderId stripeSessionId amount currency status validatedAt")
        .lean();

      if (refreshed) {
        payment = refreshed;
      }
    } catch {
      // Keep current DB status if Stripe lookup temporarily fails; next poll retries
    }
  }

  const order = await Order.findById(payment.orderId)
    .select(
      "orderCode subtotal discountAmount finalAmount couponSnapshot currency paymentStatus orderStatus paidAt items.productId items.titleSnapshot items.thumbnailSnapshot items.fileTypeSnapshot items.unitPrice"
    )
    .lean();

  if (!order) {
    throw new AppError(404, "Order not found", "NOT_FOUND");
  }

  return {
    payment: {
      stripeSessionId: payment.stripeSessionId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      validatedAt: payment.validatedAt,
    },
    order,
  };
}

export async function cancelPendingPayment(
  buyerId: string,
  stripeSessionId: string
) {
  const payment = await Payment.findOne({
    stripeSessionId,
    buyerId: new mongoose.Types.ObjectId(buyerId),
  })
    .select("_id orderId status")
    .lean();

  if (!payment) {
    throw new AppError(404, "Payment session not found", "NOT_FOUND");
  }

  if (payment.status !== "PENDING") {
    throw new AppError(
      400,
      "Only pending payments can be cancelled",
      "INVALID_STATE_TRANSITION"
    );
  }

  const sessionState = await expireOrSyncStripeSession(stripeSessionId);
  if (sessionState === "PAID") {
    throw new AppError(
      409,
      "Payment was already completed on Stripe",
      "INVALID_STATE_TRANSITION"
    );
  }

  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, status: "PENDING" },
    { $set: { status: "CANCELLED" } },
    { new: true }
  );

  if (!updatedPayment) {
    throw new AppError(
      400,
      "Payment can no longer be cancelled",
      "INVALID_STATE_TRANSITION"
    );
  }

  await Order.updateOne(
    { _id: payment.orderId, paymentStatus: "PENDING" },
    { $set: { paymentStatus: "CANCELLED", orderStatus: "CANCELLED" } }
  );

  return {
    stripeSessionId,
    status: "CANCELLED" as const,
  };
}

export async function listAdminPayments(query: ListPaymentsQuery) {
  const filter: {
    status?: PaymentStatus;
    stripeSessionId?: { $regex: string; $options: string };
  } = {};

  if (query.status) {
    filter.status = query.status;
  }

  if (query.stripeSessionId) {
    filter.stripeSessionId = {
      $regex: escapeRegex(query.stripeSessionId),
      $options: "i",
    };
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .populate("orderId", "orderCode buyerEmail paymentStatus orderStatus")
      .lean(),
    Payment.countDocuments(filter),
  ]);

  return {
    items,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
}