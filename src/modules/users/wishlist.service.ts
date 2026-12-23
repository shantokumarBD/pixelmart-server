import mongoose from "mongoose";
import { Product } from "../../models/product.model.js";
import { User } from "../../models/user.model.js";
import { AppError } from "../../utils/AppError.js";

function assertValidProductId(productId: string): mongoose.Types.ObjectId {
  if (!mongoose.isValidObjectId(productId)) {
    throw new AppError(400, "Invalid product ID", "VALIDATION_ERROR");
  }
  return new mongoose.Types.ObjectId(productId);
}

export async function getBuyerWishlist(buyerId: string) {
  const user = await User.findById(buyerId).select("wishlist").lean();
  if (!user) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  const wishlistIds = user.wishlist ?? [];
  if (wishlistIds.length === 0) {
    return { products: [], wishlistIds: [] as string[] };
  }

  const activeSellerIds = await User.find({
    role: "SELLER",
    status: "ACTIVE",
  }).distinct("_id");

  const products = await Product.find({
    _id: { $in: wishlistIds },
    status: "APPROVED",
    sellerId: { $in: activeSellerIds },
  })
    .select("-storageKey")
    .lean();

  return {
    products,
    wishlistIds: products.map((p) => p._id.toString()),
  };
}

export async function addToBuyerWishlist(
  buyerId: string,
  productId: string
): Promise<{ wishlist: string[] }> {
  const objectId = assertValidProductId(productId);

  const product = await Product.findOne({
    _id: objectId,
    status: "APPROVED",
  })
    .select("_id sellerId")
    .lean();

  if (!product) {
    throw new AppError(404, "Approved product not found", "NOT_FOUND");
  }

  const activeSeller = await User.exists({
    _id: product.sellerId,
    role: "SELLER",
    status: "ACTIVE",
  });

  if (!activeSeller) {
    throw new AppError(
      400,
      "This product is currently unavailable",
      "PRODUCT_UNAVAILABLE"
    );
  }

  const updated = await User.findByIdAndUpdate(
    buyerId,
    { $addToSet: { wishlist: product._id } },
    { new: true }
  )
    .select("wishlist")
    .lean();

  if (!updated) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return {
    wishlist: (updated.wishlist ?? []).map((id) => id.toString()),
  };
}

export async function removeFromBuyerWishlist(
  buyerId: string,
  productId: string
): Promise<{ wishlist: string[] }> {
  const objectId = assertValidProductId(productId);

  const updated = await User.findByIdAndUpdate(
    buyerId,
    { $pull: { wishlist: objectId } },
    { new: true }
  )
    .select("wishlist")
    .lean();

  if (!updated) {
    throw new AppError(404, "User not found", "NOT_FOUND");
  }

  return {
    wishlist: (updated.wishlist ?? []).map((id) => id.toString()),
  };
}