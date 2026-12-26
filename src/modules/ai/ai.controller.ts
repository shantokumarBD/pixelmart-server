import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { chatWithCatalog, recommendProducts } from "./ai.service.js";
import type { ChatRequestInput, RecommendQueryInput } from "./ai.validation.js";

export async function recommendProductsHandler(
  req: Request,
  res: Response
): Promise<void> {
  const { query, history, currentProductSlug } =
    req.body as RecommendQueryInput;
  const data = await recommendProducts(query, history, currentProductSlug);

  sendResponse(res, { data });
}

export async function chatProductsHandler(
  req: Request,
  res: Response
): Promise<void> {
  if (!req.user) {
    throw new AppError(401, "Unauthorized", "AUTH_MISSING_TOKEN");
  }

  const input = req.body as ChatRequestInput;
  const data = await chatWithCatalog(input, req.user);

  sendResponse(res, { data });
}