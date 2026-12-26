import type { Request, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

interface LimiterConfig {
  windowMs: number;
  limit: number;
  message: string;
  keyByUser?: boolean;
  skipPaths?: readonly string[];
}

function keyByUserOrIp(req: Request): string {
  if (req.user?.id) {
    return `user:${req.user.id}`;
  }
  return ipKeyGenerator(req.ip ?? "127.0.0.1");
}

/**
 * Builds an express-rate-limit middleware returning PixelMart's standard error envelope.
 */
function createRateLimiter(config: LimiterConfig) {
  return rateLimit({
    windowMs: config.windowMs,
    limit: config.limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    ...(config.keyByUser ? { keyGenerator: keyByUserOrIp } : {}),
    ...(config.skipPaths
      ? {
          skip: (req: Request) =>
            config.skipPaths?.includes(req.originalUrl.split("?")[0] ?? "") ??
            false,
        }
      : {}),
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        success: false,
        message: config.message,
        code: "RATE_LIMITED",
        details: [],
      });
    },
  });
}

export const generalApiLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 120,
  message: "Too many requests right now. Please wait a moment and try again.",
  skipPaths: ["/api/payments/webhook", "/api/health"],
});

export const aiGuestLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 15,
  message: "AI finder limit reached for now. Please wait a minute and try again.",
});

export const aiChatLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 25,
  keyByUser: true,
  message: "Too many AI chat messages in a short time. Please wait a moment.",
});

export const sensitiveActionLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  limit: 20,
  keyByUser: true,
  message: "Too many requests for this action. Please pause briefly and retry.",
});