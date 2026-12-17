import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { env } from "../configs/env.js";
import { AppError, type ErrorDetail } from "../utils/AppError.js";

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