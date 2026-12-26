import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { sensitiveActionLimiter } from "../../middlewares/rateLimiter.js";
import {
  getRecentDownloadsHandler,
  requestDownloadHandler,
} from "./download.controller.js";

const downloadRouter = Router();

downloadRouter.get(
  "/recent",
  verifyToken,
  requireRole("BUYER", "SELLER"),
  getRecentDownloadsHandler
);

downloadRouter.post(
  "/:orderId/:productId",
  verifyToken,
  requireRole("BUYER", "SELLER"),
  sensitiveActionLimiter,
  requestDownloadHandler
);

export { downloadRouter };