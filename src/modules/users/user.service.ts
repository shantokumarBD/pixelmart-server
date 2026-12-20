import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import type { UpdateMeInput } from "./user.validation.js";

const USER_PUBLIC_FIELDS =
  "_id name email image role status phone bio sellerApplication createdAt";

export async function getUserById(userId: string) {
  const user = await User.findById(userId).select(USER_PUBLIC_FIELDS).lean();

  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return user;
}

export async function updateUserById(userId: string, body: UpdateMeInput) {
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