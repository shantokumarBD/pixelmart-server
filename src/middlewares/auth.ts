import type { NextFunction, Request, Response } from "express";
import { errors, jwtVerify } from "jose";
import mongoose from "mongoose";
import { env } from "../configs/env.js";
import type { UserRole, UserStatus } from "../constants/domain.js";
import { User } from "../models/user.model.js";
import { AppError } from "../utils/AppError.js";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}


declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const jwtSecretKey = new TextEncoder().encode(env.JWT_SECRET);

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    return null;
  }

  const token = header.slice(7).trim();
  return token ? token : null;
}

async function verifyJwtSubject(token: string): Promise<string> {
  try {
    const { payload } = await jwtVerify(token, jwtSecretKey, {
      algorithms: ["HS256"],
      requiredClaims: ["sub", "exp"],
    });

    if (typeof payload.sub !== "string" || !mongoose.isValidObjectId(payload.sub)) {
      throw new AppError(401, "Invalid token subject", "AUTH_INVALID_TOKEN");
    }

    return payload.sub;
  } catch (error: unknown) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof errors.JWTExpired) {
      throw new AppError(401, "Token has expired", "AUTH_EXPIRED_TOKEN");
    }
    throw new AppError(401, "Invalid authorization token", "AUTH_INVALID_TOKEN");
  }
}

export async function verifyToken(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = readBearerToken(req);
    if (!token) {
      next(new AppError(401, "Missing authorization token", "AUTH_MISSING_TOKEN"));
      return;
    }

    const userId = await verifyJwtSubject(token);

    const user = await User.findById(userId)
      .select("_id name email role status")
      .lean();

    if (!user) {
      next(new AppError(401, "Authenticated user not found", "AUTH_USER_NOT_FOUND"));
      return;
    }

    if (user.status === "BLOCKED") {
      next(new AppError(403, "Your account has been blocked", "ACCOUNT_BLOCKED"));
      return;
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    };

    next();
  } catch (error: unknown) {
    next(error);
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, "Authentication required", "AUTH_MISSING_TOKEN"));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, "Insufficient permissions", "FORBIDDEN_ROLE"));
      return;
    }

    next();
  };
}

export const verifyAdmin = requireRole("ADMIN");
export const verifySeller = requireRole("SELLER");
export const verifyBuyer = requireRole("BUYER");