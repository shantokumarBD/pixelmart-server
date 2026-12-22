import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getAdminDashboard,
  getBuyerDashboard,
  getSellerDashboard,
} from "./dashboard.service.js";

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }
  return req.user;
}

export async function getBuyerDashboardHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireUser(req);
  const data = await getBuyerDashboard(user.id);
  sendResponse(res, { data });
}

export async function getSellerDashboardHandler(
  req: Request,
  res: Response
): Promise<void> {
  const user = requireUser(req);
  const data = await getSellerDashboard(user.id);
  sendResponse(res, { data });
}

export async function getAdminDashboardHandler(
  _req: Request,
  res: Response
): Promise<void> {
  const data = await getAdminDashboard();
  sendResponse(res, { data });
}