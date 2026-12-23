import mongoose, { Schema, type Types } from "mongoose";
import {
  DIGITAL_FILE_TYPES,
  MAX_PRODUCT_FILE_BYTES,
  MIN_PRODUCT_PRICE_PAISA,
  PRODUCT_STATUSES,
  type DigitalFileType,
  type ProductStatus,
} from "../constants/domain.js";

export interface IProduct {
  _id: Types.ObjectId;
  sellerId: Types.ObjectId;
  sellerName: string;
  categoryId: Types.ObjectId;
  categoryName: string;
  title: string;
  slug: string;
  shortDescription: string;
  fullDescription: string;
  thumbnailUrl: string;
  previewUrls: string[];
  storageKey: string;
  fileType: DigitalFileType;
  fileSizeBytes: number;
  price: number;
  discountPrice: number | null;
  tags: string[];
  version: string;
  updateNote: string | null;
  lastUpdatedAt: Date | null;
  status: ProductStatus;
  rejectionReason: string | null;
  reviewedBy: Types.ObjectId | null;
  reviewedAt: Date | null;
  totalSales: number;
  averageRating: number;
  reviewCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sellerName: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    categoryName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    shortDescription: { type: String, required: true, trim: true },
    fullDescription: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, required: true },
    previewUrls: { type: [String], required: true },
    storageKey: { type: String, required: true },
    fileType: { type: String, enum: DIGITAL_FILE_TYPES, required: true },
    fileSizeBytes: {
      type: Number,
      required: true,
      max: MAX_PRODUCT_FILE_BYTES,
    },
    price: { type: Number, required: true, min: MIN_PRODUCT_PRICE_PAISA },
    discountPrice: {
      type: Number,
      min: MIN_PRODUCT_PRICE_PAISA,
      default: null,
    },
    tags: { type: [String], required: true },
    version: { type: String, required: true, trim: true, default: "1.0.0" },
    updateNote: { type: String, trim: true, default: null },
    lastUpdatedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: PRODUCT_STATUSES,
      required: true,
      default: "PENDING",
    },
    rejectionReason: { type: String, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    totalSales: { type: Number, required: true, default: 0 },
    averageRating: { type: Number, required: true, default: 0 },
    reviewCount: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
    collection: "products",
  }
);

productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ status: 1, createdAt: -1 });
productSchema.index({ status: 1, totalSales: -1 });
productSchema.index({ status: 1, price: 1 });
productSchema.index({
  status: 1,
  categoryId: 1,
  fileType: 1,
  averageRating: -1,
});
productSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
productSchema.index({ status: 1, lastUpdatedAt: -1 });
productSchema.index({ tags: 1 });

export const Product =
  (mongoose.models.Product as mongoose.Model<IProduct> | undefined) ??
  mongoose.model<IProduct>("Product", productSchema, "products");