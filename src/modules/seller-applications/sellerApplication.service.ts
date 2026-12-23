import mongoose from "mongoose";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { PaginationMeta } from "../../utils/sendResponse.js";
import type {
  ListSellerApplicationsQuery,
  ReviewSellerApplicationInput,
  SubmitSellerApplicationInput,
} from "./sellerApplication.validation.js";

export async function getMySellerApplication(userId: string) {
  const user = await User.findById(userId)
    .select("_id role sellerApplication sellerVerification")
    .lean();

  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return {
    role: user.role,
    sellerApplication: user.sellerApplication,
    sellerVerification: user.sellerVerification,
  };
}

export async function submitSellerApplication(
  userId: string,
  body: SubmitSellerApplicationInput
) {
  const user = await User.findById(userId);

  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  if (user.role !== "BUYER") {
    throw new AppError(
      400,
      "Only buyers can apply to become a seller",
      "VALIDATION_ERROR"
    );
  }

  if (user.sellerApplication?.status === "PENDING") {
    throw new AppError(
      409,
      "Your seller application is already pending review",
      "CONFLICT"
    );
  }

  user.sellerApplication = {
    storeName: body.storeName,
    storeDescription: body.storeDescription,
    portfolioUrl: body.portfolioUrl ?? null,
    status: "PENDING",
    rejectionReason: null,
    submittedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
  };

  await user.save();

  return {
    role: user.role,
    sellerApplication: user.sellerApplication,
  };
}

export async function listSellerApplications(
  query: ListSellerApplicationsQuery
): Promise<{ applications: unknown[]; meta: PaginationMeta }> {
  const statusFilter = query.status ?? {
    $in: ["PENDING", "APPROVED", "REJECTED"] as const,
  };

  const filter = { "sellerApplication.status": statusFilter };
  const skip = (query.page - 1) * query.limit;

  const [applications, total] = await Promise.all([
    User.find(filter)
      .sort({ "sellerApplication.submittedAt": -1 })
      .skip(skip)
      .limit(query.limit)
      .select("_id name email image role status sellerApplication createdAt")
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    applications,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function reviewSellerApplication(
  applicantId: string,
  adminId: string,
  body: ReviewSellerApplicationInput
) {
  if (!mongoose.isValidObjectId(applicantId)) {
    throw new AppError(400, "Invalid user ID", "VALIDATION_ERROR");
  }

  const user = await User.findById(applicantId);
  if (!user) {
    throw new AppError(404, "Applicant not found", "NOT_FOUND");
  }

  if (user.sellerApplication?.status !== "PENDING") {
    throw new AppError(
      400,
      "Only pending applications can be reviewed",
      "VALIDATION_ERROR"
    );
  }

  if (body.action === "APPROVE") {
    user.role = "SELLER";
    user.sellerApplication.status = "APPROVED";
    user.sellerApplication.rejectionReason = null;
  } else {
    user.sellerApplication.status = "REJECTED";
    user.sellerApplication.rejectionReason =
      body.rejectionReason ?? "Application rejected by admin";
  }

  user.sellerApplication.reviewedAt = new Date();
  user.sellerApplication.reviewedBy = new mongoose.Types.ObjectId(adminId);

  await user.save();

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    sellerApplication: user.sellerApplication,
  };
}