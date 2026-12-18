import type { Request, Response } from "express";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import type { UpdateMeInput } from "./user.validation.js";

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const user = await User.findById(req.user.id)
    .select(
      "_id name email image role status phone bio sellerApplication createdAt"
    )
    .lean();

  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  sendResponse(res, {
    data: user,
  });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const body = req.body as UpdateMeInput;

  if (Object.keys(body).length === 0) {
    throw new AppError(400, "No fields provided to update", "VALIDATION_ERROR");
  }

  const updated = await User.findByIdAndUpdate(
    req.user.id,
    { $set: body },
    { new: true, runValidators: true }
  )
    .select(
      "_id name email image role status phone bio sellerApplication createdAt"
    )
    .lean();

  if (!updated) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  sendResponse(res, {
    message: "Profile updated successfully",
    data: updated,
  });
}