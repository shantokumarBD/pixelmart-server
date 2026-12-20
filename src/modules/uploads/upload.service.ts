import { cloudinary } from "../../configs/cloudinary.js";
import { env } from "../../configs/env.js";
import type { CloudinarySignInput } from "./upload.validation.js";

export interface CloudinarySignaturePayload {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  resourceType: "image" | "raw";
  uploadType: "upload" | "authenticated";
}

export function createCloudinaryUploadSignature(
  kind: CloudinarySignInput["kind"]
): CloudinarySignaturePayload {
  const timestamp = Math.floor(Date.now() / 1000);

  if (kind === "product_file") {
    const folder = "pixelmart/product-files";
    const signature = cloudinary.utils.api_sign_request(
      { folder, timestamp, type: "authenticated" },
      env.CLOUDINARY_API_SECRET
    );

    return {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      timestamp,
      signature,
      folder,
      resourceType: "raw",
      uploadType: "authenticated",
    };
  }

  const folder = "pixelmart/product-images";
  const signature = cloudinary.utils.api_sign_request(
    { folder, timestamp },
    env.CLOUDINARY_API_SECRET
  );

  return {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    timestamp,
    signature,
    folder,
    resourceType: "image",
    uploadType: "upload",
  };
}