import mongoose, { Schema, type Types } from "mongoose";

export interface IReview {
  _id: Types.ObjectId;
  productId: Types.ObjectId;
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  buyerName: string;
  productTitle: string;
  rating: number;
  comment: string;
  isRemoved: boolean;
  moderationReason: string | null;
  moderatedBy: Types.ObjectId | null;
  moderatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    buyerName: { type: String, required: true, trim: true },
    productTitle: { type: String, required: true, trim: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true },
    isRemoved: { type: Boolean, required: true, default: false },
    moderationReason: { type: String, default: null },
    moderatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    moderatedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "reviews",
  }
);

reviewSchema.index({ productId: 1, buyerId: 1 }, { unique: true });
reviewSchema.index({ productId: 1, isRemoved: 1, createdAt: -1 });
reviewSchema.index({ buyerId: 1, isRemoved: 1, createdAt: -1 });
reviewSchema.index({ sellerId: 1, isRemoved: 1, rating: 1 });
reviewSchema.index({ isRemoved: 1, createdAt: -1 });

export const Review =
  (mongoose.models.Review as mongoose.Model<IReview> | undefined) ??
  mongoose.model<IReview>("Review", reviewSchema, "reviews");