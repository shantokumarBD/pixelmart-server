import mongoose from "mongoose";
import { createSignedRawDownloadUrl } from "../../configs/cloudinary.js";
import { Order } from "../../models/order.model.js";
import { Product } from "../../models/product.model.js";
import { AppError } from "../../utils/AppError.js";

export async function getRecentDownloads(userId: string, limit: number) {
  const buyerObjectId = new mongoose.Types.ObjectId(userId);

  return Order.aggregate([
    {
      $match: {
        buyerId: buyerObjectId,
        paymentStatus: "PAID",
      },
    },
    { $unwind: "$items" },
    {
      $match: {
        "items.lastDownloadedAt": { $ne: null },
      },
    },
    {
      $sort: {
        "items.lastDownloadedAt": -1,
      },
    },
    { $limit: limit },
    {
      $project: {
        _id: 0,
        orderId: "$_id",
        orderCode: 1,
        paidAt: 1,
        productId: "$items.productId",
        titleSnapshot: "$items.titleSnapshot",
        thumbnailSnapshot: "$items.thumbnailSnapshot",
        fileTypeSnapshot: "$items.fileTypeSnapshot",
        downloadCount: "$items.downloadCount",
        lastDownloadedAt: "$items.lastDownloadedAt",
      },
    },
  ]);
}

export async function generatePaidDownloadLink(
  userId: string,
  orderId: string,
  productId: string
) {
  const order = await Order.findById(orderId).lean();

  if (!order) {
    throw new AppError(404, "Order not found", "NOT_FOUND");
  }

  if (order.buyerId.toString() !== userId) {
    throw new AppError(
      403,
      "You do not have permission to download from this order",
      "FORBIDDEN_OWNERSHIP"
    );
  }

  if (order.paymentStatus !== "PAID") {
    throw new AppError(
      403,
      "Downloads unlock only after payment is confirmed",
      "INVALID_STATE_TRANSITION"
    );
  }

  const matchedItem = order.items.find(
    (item) => item.productId.toString() === productId
  );

  if (!matchedItem) {
    throw new AppError(404, "Product not found in this order", "NOT_FOUND");
  }

  const latestProduct = await Product.findById(matchedItem.productId)
    .select("storageKey status fileType")
    .lean();

  const resolvedStorageKey =
    latestProduct && latestProduct.status === "APPROVED"
      ? latestProduct.storageKey
      : matchedItem.storageKeySnapshot;

  const resolvedFileType =
    latestProduct && latestProduct.status === "APPROVED"
      ? latestProduct.fileType
      : matchedItem.fileTypeSnapshot;

  const now = new Date();
  await Order.updateOne(
    {
      _id: order._id,
      buyerId: new mongoose.Types.ObjectId(userId),
      paymentStatus: "PAID",
      "items.productId": new mongoose.Types.ObjectId(productId),
    },
    {
      $inc: { "items.$.downloadCount": 1 },
      $set: { "items.$.lastDownloadedAt": now },
    }
  );

  const downloadUrl = createSignedRawDownloadUrl(resolvedStorageKey, 120);

  return {
    downloadUrl,
    expiresInSeconds: 120,
    fileName: matchedItem.titleSnapshot,
    fileType: resolvedFileType,
    downloadCount: matchedItem.downloadCount + 1,
    lastDownloadedAt: now.toISOString(),
  };
}