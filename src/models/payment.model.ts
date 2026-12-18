import mongoose, { Schema, type Types } from "mongoose";
import {
  MIN_PRODUCT_PRICE_PAISA,
  PAYMENT_GATEWAYS,
  PAYMENT_STATUSES,
  type PaymentGateway,
  type PaymentStatus,
} from "../constants/domain.js";

export interface IStripeDetails {
  eventId: string | null;
  paymentMethodType: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  receiptUrl: string | null;
}

export interface IPayment {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;
  gateway: PaymentGateway;
  stripeSessionId: string;
  paymentIntentId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  validatedAt: Date | null;
  stripeDetails: IStripeDetails | null;
  createdAt: Date;
  updatedAt: Date;
}

const stripeDetailsSchema = new Schema<IStripeDetails>(
  {
    eventId: { type: String, default: null },
    paymentMethodType: { type: String, default: null },
    cardBrand: { type: String, default: null },
    cardLast4: { type: String, default: null },
    receiptUrl: { type: String, default: null },
  },
  { _id: false }
);

const paymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    gateway: {
      type: String,
      enum: PAYMENT_GATEWAYS,
      required: true,
      default: "STRIPE",
    },
    stripeSessionId: { type: String, required: true },
    paymentIntentId: { type: String },
    amount: { type: Number, required: true, min: MIN_PRODUCT_PRICE_PAISA },
    currency: { type: String, required: true, default: "BDT" },
    status: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: "PENDING",
    },
    validatedAt: { type: Date, default: null },
    stripeDetails: { type: stripeDetailsSchema, default: null },
  },
  {
    timestamps: true,
    collection: "payments",
  }
);

paymentSchema.index({ stripeSessionId: 1 }, { unique: true });
paymentSchema.index({ paymentIntentId: 1 }, { unique: true, sparse: true });
paymentSchema.index({ orderId: 1 });
paymentSchema.index({ buyerId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

export const Payment =
  (mongoose.models.Payment as mongoose.Model<IPayment> | undefined) ??
  mongoose.model<IPayment>("Payment", paymentSchema, "payments");