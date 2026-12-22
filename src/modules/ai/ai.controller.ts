import type { Request, Response } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { recommendProducts } from "./ai.service.js";
import type { RecommendQueryInput } from "./ai.validation.js";

export async function recommendProductsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const { query } = req.body as RecommendQueryInput;
  const data = await recommendProducts(query);

  sendResponse(res, { data });
}