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
  type SubmitVerificationInput,
} from "./sellerApplication.validation.js";
import {
  listSellerVerifications,
  reviewSellerVerification,
  submitSellerVerification,
} from "./verification.service.js";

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

export async function submitVerificationHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const data = await submitSellerVerification(
    req.user.id,
    req.body as SubmitVerificationInput
  );

  sendResponse(res, {
    statusCode: 201,
    message: "Verification request submitted for admin review",
    data,
  });
}

export async function getAllVerificationsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const query = listSellerApplicationsQuerySchema.parse(req.query);
  const result = await listSellerVerifications(query);

  sendResponse(res, {
    data: result.verifications,
    meta: result.meta,
  });
}

export async function reviewVerificationHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN");
  }

  const sellerId = String(req.params.userId ?? "").trim();
  if (!sellerId) {
    throw new AppError(400, "Seller ID is required", "VALIDATION_ERROR");
  }

  const body = req.body as ReviewSellerApplicationInput;
  const data = await reviewSellerVerification(sellerId, req.user.id, body);

  sendResponse(res, {
    message:
      body.action === "APPROVE"
        ? "Seller verified badge granted"
        : "Seller verification rejected",
    data,
  });
}