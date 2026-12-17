import { v2 as cloudinary } from "cloudinary";
import { env } from "./env.js";

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

export function createSignedRawDownloadUrl(
  storageKey: string,
  ttlSeconds = 120
): string {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;

  return cloudinary.utils.private_download_url(storageKey, "", {
    resource_type: "raw",
    type: "authenticated",
    expires_at: expiresAt,
    attachment: true,
  });
}

export { cloudinary };