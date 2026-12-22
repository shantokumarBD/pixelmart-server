import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import {
  getAdminDashboardHandler,
  getBuyerDashboardHandler,
  getSellerDashboardHandler,
} from "./dashboard.controller.js";

const dashboardRouter = Router();

dashboardRouter.get(
  "/buyer",
  verifyToken,
  requireRole("BUYER"),
  getBuyerDashboardHandler
);

dashboardRouter.get(
  "/seller",
  verifyToken,
  requireRole("SELLER"),
  getSellerDashboardHandler
);

dashboardRouter.get(
  "/admin",
  verifyToken,
  requireRole("ADMIN"),
  getAdminDashboardHandler
);

export { dashboardRouter };