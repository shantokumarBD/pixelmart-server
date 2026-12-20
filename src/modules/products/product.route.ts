import { Router } from "express";
import { getProductBySlug, getPublicProducts } from "./product.controller.js";

const productRouter = Router();

productRouter.get("/", getPublicProducts);
productRouter.get("/:slug", getProductBySlug);

export { productRouter };