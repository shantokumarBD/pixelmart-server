import type { Request, Response } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { createCloudinaryUploadSignature } from "./upload.service.js";
import type { CloudinarySignInput } from "./upload.validation.js";

export function signCloudinaryUpload(req: Request, res: Response): void {
  const body = req.body as CloudinarySignInput;
  const payload = createCloudinaryUploadSignature(body.kind);

  sendResponse(res, {
    data: payload,
  });
}