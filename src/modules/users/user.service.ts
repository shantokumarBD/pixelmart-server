import mongoose from "mongoose";
import type { UserRole, UserStatus } from "../../constants/domain.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { ListUsersQuery, UpdateMeInput } from "./user.validation.js";

const USER_PUBLIC_FIELDS =
  "_id name email image role status phone bio wishlist sellerApplication sellerVerification createdAt";

interface UserFilterQuery {
  role?: UserRole;
  status?: UserStatus;
  $or?: Array<{ name: RegExp } | { email: RegExp }>;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertValidUserId(userId: string): void {
  if (!mongoose.isValidObjectId(userId)) {
    throw new AppError(400, "Invalid user ID", "VALIDATION_ERROR");
  }
}

async function ensureAnotherActiveAdminExists(
  excludeUserId: mongoose.Types.ObjectId
): Promise<void> {
  const otherActiveAdmins = await User.countDocuments({
    _id: { $ne: excludeUserId },
    role: "ADMIN" as const,
    status: "ACTIVE" as const,
  });

  if (otherActiveAdmins === 0) {
    throw new AppError(
      400,
      "At least one active admin must remain on the platform",
      "VALIDATION_ERROR"
    );
  }
}

export async function getUserById(userId: string) {
  assertValidUserId(userId);
  const user = await User.findById(userId).select(USER_PUBLIC_FIELDS).lean();

  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return user;
}

export async function updateUserById(userId: string, body: UpdateMeInput) {
  assertValidUserId(userId);
  if (Object.keys(body).length === 0) {
    throw new AppError(400, "No fields provided to update", "VALIDATION_ERROR");
  }

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: body },
    { new: true, runValidators: true }
  )
    .select(USER_PUBLIC_FIELDS)
    .lean();

  if (!updated) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return updated;
}

export async function listUsers(query: ListUsersQuery) {
  const filter: UserFilterQuery = {};

  if (query.role) {
    filter.role = query.role;
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.search) {
    const pattern = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const skip = (query.page - 1) * query.limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .select(USER_PUBLIC_FIELDS)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    users,
    meta: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function updateUserRole(userId: string, nextRole: UserRole) {
  assertValidUserId(userId);

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  if (user.role === "ADMIN" && nextRole !== "ADMIN") {
    await ensureAnotherActiveAdminExists(user._id);
  }

  user.role = nextRole;
  await user.save();

  return getUserById(userId);
}

export async function updateUserStatus(userId: string, nextStatus: UserStatus) {
  assertValidUserId(userId);

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  if (user.role === "ADMIN" && nextStatus === "BLOCKED") {
    await ensureAnotherActiveAdminExists(user._id);
  }

  user.status = nextStatus;
  await user.save();

  return getUserById(userId);
}