import { Router } from "express";
import { requireRole, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { signCloudinaryUpload } from "./upload.controller.js";
import { cloudinarySignSchema } from "./upload.validation.js";

const uploadRouter = Router();

uploadRouter.post(
  "/cloudinary-sign",
  verifyToken,
  requireRole("SELLER", "ADMIN"),
  validateBody(cloudinarySignSchema),
  signCloudinaryUpload
);

export { uploadRouter };