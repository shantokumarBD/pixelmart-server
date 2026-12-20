import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getUserById, updateUserById } from "./user.service.js";
import type { UpdateMeInput } from "./user.validation.js";

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const user = await getUserById(req.user.id);

  sendResponse(res, {
    data: user,
  });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const updated = await updateUserById(req.user.id, req.body as UpdateMeInput);

  sendResponse(res, {
    message: "Profile updated successfully",
    data: updated,
  });
}