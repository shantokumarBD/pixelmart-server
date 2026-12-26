import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.js";
import {
  aiChatLimiter,
  aiGuestLimiter,
} from "../../middlewares/rateLimiter.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  chatProductsHandler,
  recommendProductsHandler,
} from "./ai.controller.js";
import { chatRequestSchema, recommendQuerySchema } from "./ai.validation.js";

const aiRouter = Router();

aiRouter.post(
  "/recommend",
  aiGuestLimiter,
  validateBody(recommendQuerySchema),
  recommendProductsHandler
);

aiRouter.post(
  "/chat",
  verifyToken,
  aiChatLimiter,
  validateBody(chatRequestSchema),
  chatProductsHandler
);

export { aiRouter };