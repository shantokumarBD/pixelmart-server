import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../configs/env.js";
import { AppError, type ErrorDetail } from "../utils/AppError.js";

function isInvalidJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: unknown }).status === 400 &&
    "body" in err
  );
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export function globalErrorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  let statusCode = 500;
  let message = "Internal server error";
  let code = "INTERNAL_ERROR";
  let details: ErrorDetail[] = [];

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = "Validation failed";
    code = "VALIDATION_ERROR";
    details = err.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    }));
  } else if (isInvalidJsonError(err)) {
    statusCode = 400;
    message = "Invalid JSON request body";
    code = "VALIDATION_ERROR";
  } else if (err instanceof Error && err.name === "CastError") {
    statusCode = 400;
    message = "Invalid identifier format";
    code = "VALIDATION_ERROR";
  } else if (isDuplicateKeyError(err)) {
    statusCode = 409;
    message = "Resource already exists";
    code = "CONFLICT";
  } else if (err instanceof Error && env.NODE_ENV !== "production") {
    message = err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    code,
    details,
  });
}