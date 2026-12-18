import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.js";
import { validateBody } from "../../middlewares/validateRequest.js";
import { getMe, updateMe } from "./user.controller.js";
import { updateMeSchema } from "./user.validation.js";

const userRouter = Router();

userRouter.get("/me", verifyToken, getMe);
userRouter.patch("/me", verifyToken, validateBody(updateMeSchema), updateMe);

export { userRouter };