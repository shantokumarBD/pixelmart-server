import mongoose, { Schema, type Types } from "mongoose";
import {
  SELLER_APPLICATION_STATUSES,
  USER_ROLES,
  USER_STATUSES,
  type SellerApplicationStatus,
  type UserRole,
  type UserStatus,
} from "../constants/domain.js";

export interface ISellerApplication {
  storeName: string | null;
  storeDescription: string | null;
  portfolioUrl: string | null;
  status: SellerApplicationStatus;
  rejectionReason: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: Types.ObjectId | null;
}

export interface ISellerVerification {
  documentUrl: string | null;
  note: string | null;
  status: SellerApplicationStatus;
  rejectionReason: string | null;
  submittedAt: Date | null;
  reviewedAt: Date | null;
  reviewedBy: Types.ObjectId | null;
}

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: UserRole;
  status: UserStatus;
  phone: string | null;
  bio: string | null;
  wishlist: Types.ObjectId[];
  sellerApplication: ISellerApplication;
  sellerVerification: ISellerVerification;
  createdAt: Date;
  updatedAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    storeName: { type: String, default: null },
    storeDescription: { type: String, default: null },
    portfolioUrl: { type: String, default: null },
    status: {
      type: String,
      enum: SELLER_APPLICATION_STATUSES,
      required: true,
      default: "NONE",
    },
    rejectionReason: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const sellerVerificationSchema = new Schema<ISellerVerification>(
  {
    documentUrl: { type: String, default: null },
    note: { type: String, default: null },
    status: {
      type: String,
      enum: SELLER_APPLICATION_STATUSES,
      required: true,
      default: "NONE",
    },
    rejectionReason: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, required: true, default: false },
    image: { type: String, default: null },
    role: {
      type: String,
      enum: USER_ROLES,
      required: true,
      default: "BUYER",
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      required: true,
      default: "ACTIVE",
    },
    phone: { type: String, default: null },
    bio: { type: String, maxlength: 500, default: null },
    wishlist: {
      type: [{ type: Schema.Types.ObjectId, ref: "Product" }],
      default: [],
    },
    sellerApplication: {
      type: sellerApplicationSchema,
      required: true,
      default: () => ({ status: "NONE" }),
    },
    sellerVerification: {
      type: sellerVerificationSchema,
      required: true,
      default: () => ({ status: "NONE" }),
    },
  },
  {
    timestamps: true,
    collection: "users",
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });
userSchema.index({
  "sellerApplication.status": 1,
  "sellerApplication.submittedAt": -1,
});
userSchema.index({
  "sellerVerification.status": 1,
  "sellerVerification.submittedAt": -1,
});

export const User =
  (mongoose.models.User as mongoose.Model<IUser> | undefined) ??
  mongoose.model<IUser>("User", userSchema, "users");