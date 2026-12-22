import { Router } from "express";
import { verifyAdmin, verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import {
  changeUserRole,
  changeUserStatus,
  getAllUsers,
  getMe,
  getPublicCreatorsHandler,
  getPublicSellerProfileHandler,
  getSingleUser,
  updateMe,
} from "./user.controller.js";
import {
  updateMeSchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} from "./user.validation.js";

const userRouter = Router();

// Public routes (MUST stay before dynamic /:id)
userRouter.get("/creators", getPublicCreatorsHandler);
userRouter.get("/sellers/:id", getPublicSellerProfileHandler);

userRouter.get("/me", verifyToken, getMe);
userRouter.patch("/me", verifyToken, validateBody(updateMeSchema), updateMe);

userRouter.get("/", verifyToken, verifyAdmin, getAllUsers);
userRouter.get("/:id", verifyToken, verifyAdmin, getSingleUser);
userRouter.patch(
  "/:id/role",
  verifyToken,
  verifyAdmin,
  validateBody(updateUserRoleSchema),
  changeUserRole
);
userRouter.patch(
  "/:id/status",
  verifyToken,
  verifyAdmin,
  validateBody(updateUserStatusSchema),
  changeUserStatus
);

export { userRouter };