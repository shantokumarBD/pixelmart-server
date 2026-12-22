import { Router } from "express";
import { validateBody } from "../../middlewares/validateRequest.js";
import { recommendProductsHandler } from "./ai.controller.js";
import { recommendQuerySchema } from "./ai.validation.js";

const aiRouter = Router();

aiRouter.post(
  "/recommend",
  validateBody(recommendQuerySchema),
  recommendProductsHandler
);

export { aiRouter };