import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getMySellerApplication,
  listSellerApplications,
  reviewSellerApplication,
  submitSellerApplication,
} from "./sellerApplication.service.js";
import {
  listSellerApplicationsQuerySchema,
  type ReviewSellerApplicationInput,
  type SubmitSellerApplicationInput,
} from "./sellerApplication.validation.js";

export async function getMyApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await getMySellerApplication(req.user.id);

  sendResponse(res, {
    data,
  });
}

export async function submitApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await submitSellerApplication(
    req.user.id,
    req.body as SubmitSellerApplicationInput
  );

  sendResponse(res, {
    statusCode: 201,
    message: "Seller application submitted for review",
    data,
  });
}

export async function getAllApplications(
  req: Request,
  res: Response
): Promise<void> {
  const query = listSellerApplicationsQuerySchema.parse(req.query);
  const result = await listSellerApplications(query);

  sendResponse(res, {
    data: result.applications,
    meta: result.meta,
  });
}

export async function reviewApplication(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const rawId = req.params.userId;
  const applicantId = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!applicantId) {
    throw new AppError(400, "Applicant ID is required", "VALIDATION_ERROR");
  }

  const body = req.body as ReviewSellerApplicationInput;
  const data = await reviewSellerApplication(applicantId, req.user.id, body);

  sendResponse(res, {
    message:
      body.action === "APPROVE"
        ? "Seller application approved"
        : "Seller application rejected",
    data,
  });
}