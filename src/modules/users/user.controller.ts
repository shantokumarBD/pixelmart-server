import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getPublicSellerProfile,
  listPublicCreators,
} from "./creator.service.js";
import {
  getUserById,
  listUsers,
  updateUserById,
  updateUserRole,
  updateUserStatus,
} from "./user.service.js";
import {
  listUsersQuerySchema,
  type UpdateMeInput,
  type UpdateUserRoleInput,
  type UpdateUserStatusInput,
} from "./user.validation.js";
import {
  addToBuyerWishlist,
  getBuyerWishlist,
  removeFromBuyerWishlist,
} from "./wishlist.service.js";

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

export async function getWishlistHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await getBuyerWishlist(req.user.id);
  sendResponse(res, { data });
}

export async function addWishlistHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await addToBuyerWishlist(
    req.user.id,
    String(req.params.productId ?? "")
  );

  sendResponse(res, {
    message: "Added to wishlist",
    data,
  });
}

export async function removeWishlistHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await removeFromBuyerWishlist(
    req.user.id,
    String(req.params.productId ?? "")
  );

  sendResponse(res, {
    message: "Removed from wishlist",
    data,
  });
}

export async function getAllUsers(req: Request, res: Response): Promise<void> {
  const query = listUsersQuerySchema.parse(req.query);
  const result = await listUsers(query);

  sendResponse(res, {
    data: result.users,
    meta: result.meta,
  });
}

export async function getSingleUser(
  req: Request,
  res: Response
): Promise<void> {
  const user = await getUserById(String(req.params.id));

  sendResponse(res, {
    data: user,
  });
}

export async function changeUserRole(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as UpdateUserRoleInput;
  const updated = await updateUserRole(String(req.params.id), body.role);

  sendResponse(res, {
    message: "User role updated successfully",
    data: updated,
  });
}

export async function changeUserStatus(
  req: Request,
  res: Response
): Promise<void> {
  const body = req.body as UpdateUserStatusInput;
  const updated = await updateUserStatus(String(req.params.id), body.status);

  sendResponse(res, {
    message: "User status updated successfully",
    data: updated,
  });
}

export async function getPublicCreatorsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const rawLimit = Number(req.query.limit ?? 6);
  const limit = Number.isFinite(rawLimit) ? rawLimit : 6;
  const data = await listPublicCreators(limit);

  sendResponse(res, { data });
}

export async function getPublicSellerProfileHandler(
  req: Request,
  res: Response
): Promise<void> {
  const sellerId = String(req.params.id ?? "").trim();
  const data = await getPublicSellerProfile(sellerId);

  sendResponse(res, { data });
}