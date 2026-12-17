import { cloudinary, createSignedRawDownloadUrl } from "../configs/cloudinary.js";

async function run(): Promise<void> {
  // Minimal valid empty .zip file as base64 data URI
  const tinyZipDataUri = "data:application/zip;base64,UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==";

  const uploaded = await cloudinary.uploader.upload(tinyZipDataUri, {
    resource_type: "raw",
    type: "authenticated",
    public_id: "pixelmart/smoke-test/hello.zip",
    overwrite: true,
  });

  const signedUrl = createSignedRawDownloadUrl(uploaded.public_id, 120);

  console.log("Uploaded storageKey:", uploaded.public_id);
  console.log("File bytes:", uploaded.bytes);
  console.log("120s Signed Download URL:\n", signedUrl);
}

run().catch((err: unknown) => {
  console.error("Cloudinary smoke test failed:", err);
  process.exit(1);
});