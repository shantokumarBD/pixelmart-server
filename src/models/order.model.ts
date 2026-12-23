import mongoose, { Schema, type Types } from "mongoose";
import {
  DIGITAL_FILE_TYPES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PLATFORM_COMMISSION_RATE,
  type DigitalFileType,
  type OrderStatus,
  type PaymentStatus,
} from "../constants/domain.js";

export interface IOrderItem {
  productId: Types.ObjectId;
  sellerId: Types.ObjectId;
  titleSnapshot: string;
  thumbnailSnapshot: string;
  fileTypeSnapshot: DigitalFileType;
  storageKeySnapshot: string;
  unitPrice: number;
  quantity: number;
  commissionRate: number;
  commissionAmount: number;
  sellerNetAmount: number;
  downloadCount: number;
  lastDownloadedAt: Date | null;
}

export interface ICouponSnapshot {
  code: string;
  discountPercent: number;
  discountAmount: number;
}

export interface IOrder {
  _id: Types.ObjectId;
  orderCode: string;
  buyerId: Types.ObjectId;
  buyerEmail: string;
  items: IOrderItem[];
  subtotal: number;
  discountAmount: number;
  finalAmount: number;
  couponSnapshot: ICouponSnapshot | null;
  currency: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  paidAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    titleSnapshot: { type: String, required: true },
    thumbnailSnapshot: { type: String, required: true },
    fileTypeSnapshot: {
      type: String,
      enum: DIGITAL_FILE_TYPES,
      required: true,
    },
    storageKeySnapshot: { type: String, required: true },
    unitPrice: { type: Number, required: true },
    quantity: { type: Number, required: true, default: 1 },
    commissionRate: {
      type: Number,
      required: true,
      default: PLATFORM_COMMISSION_RATE,
    },
    commissionAmount: { type: Number, required: true },
    sellerNetAmount: { type: Number, required: true },
    downloadCount: { type: Number, required: true, default: 0 },
    lastDownloadedAt: { type: Date, default: null },
  },
  { _id: false }
);

const couponSnapshotSchema = new Schema<ICouponSnapshot>(
  {
    code: { type: String, required: true, uppercase: true, trim: true },
    discountPercent: { type: Number, required: true },
    discountAmount: { type: Number, required: true },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderCode: { type: String, required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    buyerEmail: { type: String, required: true, lowercase: true, trim: true },
    items: { type: [orderItemSchema], required: true },
    subtotal: { type: Number, required: true },
    discountAmount: { type: Number, required: true, default: 0 },
    finalAmount: { type: Number, required: true },
    couponSnapshot: { type: couponSnapshotSchema, default: null },
    currency: { type: String, required: true, default: "BDT" },
    paymentStatus: {
      type: String,
      enum: PAYMENT_STATUSES,
      required: true,
      default: "PENDING",
    },
    orderStatus: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
      default: "PENDING",
    },
    paidAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "orders",
  }
);

orderSchema.index({ orderCode: 1 }, { unique: true });
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ buyerId: 1, paymentStatus: 1, "items.productId": 1 });
orderSchema.index({ buyerId: 1, paymentStatus: 1, "items.lastDownloadedAt": -1 });
orderSchema.index({ "items.sellerId": 1, paymentStatus: 1, createdAt: -1 });
orderSchema.index({ paymentStatus: 1, createdAt: -1 });
orderSchema.index({ buyerEmail: 1 });

export const Order =
  (mongoose.models.Order as mongoose.Model<IOrder> | undefined) ??
  mongoose.model<IOrder>("Order", orderSchema, "orders");