import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  generatePaidDownloadLink,
  getRecentDownloads,
} from "./download.service.js";
import {
  downloadParamsSchema,
  recentDownloadsQuerySchema,
} from "./download.validation.js";

export async function getRecentDownloadsHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const parsed = recentDownloadsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    throw parsed.error;
  }

  const data = await getRecentDownloads(req.user.id, parsed.data.limit);

  sendResponse(res, {
    data,
  });
}

export async function requestDownloadHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const parsed = downloadParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    throw parsed.error;
  }

  const data = await generatePaidDownloadLink(
    req.user.id,
    parsed.data.orderId,
    parsed.data.productId
  );

  sendResponse(res, {
    message: "Signed download link generated",
    data,
  });
}