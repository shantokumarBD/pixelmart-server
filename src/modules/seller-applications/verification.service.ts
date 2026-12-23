import mongoose from "mongoose";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";
import type {
  ListSellerApplicationsQuery,
  ReviewSellerApplicationInput,
  SubmitVerificationInput,
} from "./sellerApplication.validation.js";

export async function submitSellerVerification(
  sellerId: string,
  body: SubmitVerificationInput
) {
  const user = await User.findById(sellerId);
  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  if (user.role !== "SELLER") {
    throw new AppError(
      403,
      "Only active sellers can request verification",
      "FORBIDDEN_ROLE"
    );
  }

  if (user.sellerVerification?.status === "APPROVED") {
    throw new AppError(409, "Your store is already verified", "CONFLICT");
  }

  if (user.sellerVerification?.status === "PENDING") {
    throw new AppError(
      409,
      "Your verification request is already pending review",
      "CONFLICT"
    );
  }

  user.sellerVerification = {
    documentUrl: body.documentUrl,
    note: body.note ?? null,
    status: "PENDING",
    rejectionReason: null,
    submittedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
  };

  await user.save();

  return {
    role: user.role,
    sellerVerification: user.sellerVerification,
  };
}

export async function listSellerVerifications(
  query: ListSellerApplicationsQuery
): Promise<{ verifications: unknown[]; meta: PaginationMeta }> {
  const statusFilter = query.status ?? {
    $in: ["PENDING", "APPROVED", "REJECTED"] as const,
  };

  const filter = {
    role: "SELLER" as const,
    "sellerVerification.status": statusFilter,
  };
  const skip = (query.page - 1) * query.limit;

  const [verifications, total] = await Promise.all([
    User.find(filter)
      .sort({ "sellerVerification.submittedAt": -1 })
      .skip(skip)
      .limit(query.limit)
      .select(
        "_id name email image role status sellerApplication.storeName sellerVerification createdAt"
      )
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    verifications,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function reviewSellerVerification(
  sellerId: string,
  adminId: string,
  body: ReviewSellerApplicationInput
) {
  if (!mongoose.isValidObjectId(sellerId)) {
    throw new AppError(400, "Invalid seller ID", "VALIDATION_ERROR");
  }

  const user = await User.findById(sellerId);
  if (!user) {
    throw new AppError(404, "Seller not found", "NOT_FOUND");
  }

  if (user.sellerVerification?.status !== "PENDING") {
    throw new AppError(
      400,
      "Only pending verification requests can be reviewed",
      "VALIDATION_ERROR"
    );
  }

  if (body.action === "APPROVE") {
    user.sellerVerification.status = "APPROVED";
    user.sellerVerification.rejectionReason = null;
  } else {
    user.sellerVerification.status = "REJECTED";
    user.sellerVerification.rejectionReason =
      body.rejectionReason ?? "Verification rejected by admin";
  }

  user.sellerVerification.reviewedAt = new Date();
  user.sellerVerification.reviewedBy = new mongoose.Types.ObjectId(adminId);

  await user.save();

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    sellerVerification: user.sellerVerification,
  };
}